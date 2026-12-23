"use strict";
// A short film of one story, made on the phone: the pictures (paintings and photo) move slowly, the real voice plays,
// and the words come up as captions. Nothing leaves the device. Rendered in real time onto a canvas and recorded.
const FILM_W = 720, FILM_H = 1280, FILM_TITLE = 3, FILM_END = 3.5, FILM_SHOT = 11, FILM_FADE = 0.6, FILM_DEFAULT = 90;

function captionChunks(text, n = 9) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean), out = []; let cur = [];
  for (const w of words) { cur.push(w); if ((cur.length >= n && /[,.?!;:]$/.test(w)) || cur.length >= n + 5) { out.push(cur.join(" ")); cur = []; } }
  if (cur.length) out.push(cur.join(" "));
  return out;
}
// answers: [{ dur, text }], in order; pics: how many pictures there are. Times in seconds from the start of the film.
function filmPlan(answers, pics, { title = "", who = "", me = "", when = "" } = {}) {
  const scenes = [{ kind: "title", start: 0, dur: FILM_TITLE, shots: [{ t0: 0, pic: pics ? 0 : -1 }], caps: [], title, who, when }];
  let t = FILM_TITLE, shot = pics > 1 ? 1 : 0;
  answers.forEach((a, i) => {
    const dur = Math.max(0.5, Number(a.dur) || 0), shots = [];
    for (let s = 0; s < dur; s += FILM_SHOT) { shots.push({ t0: t + s, pic: pics ? shot % pics : -1 }); shot++; }
    const parts = captionChunks(a.text), words = parts.map((p) => p.split(" ").length), total = words.reduce((x, y) => x + y, 0) || 1;
    let c = t; const caps = parts.map((p, k) => { const d = dur * words[k] / total, cap = { t0: c, t1: c + d, text: p }; c += d; return cap; });
    scenes.push({ kind: "answer", start: t, dur, shots, caps, audio: i }); t += dur;
  });
  scenes.push({ kind: "end", start: t, dur: FILM_END, shots: [{ t0: t, pic: pics ? 0 : -1 }], caps: [], who, me, when });
  return { scenes, total: t + FILM_END };
}
const filmShots = (plan) => plan.scenes.flatMap((s) => s.shots);
function filmMime() {
  if (typeof MediaRecorder === "undefined") return "";
  return ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
}
const canFilm = () => !!filmMime() && typeof HTMLCanvasElement !== "undefined" && !!HTMLCanvasElement.prototype.captureStream && !!(window.AudioContext || window.webkitAudioContext);

function wrapLines(ctx, text, max) {
  const out = []; let line = "";
  for (const w of text.split(" ")) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
async function renderFilm({ sid, ids, onProgress = () => {}, signal } = {}) {
  const st = storyFor(sid), parts = interviewClips(sid).filter((c) => ids.includes(c.id) && hasAudio(c));
  if (!parts.length) throw new Error("Choose at least one recording.");
  const mime = filmMime(); if (!canFilm()) throw new Error("This browser can't make films. Try Chrome, or Safari on an iPhone.");
  const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
  try {
    const bufs = [];
    for (const c of parts) { try { bufs.push(await ac.decodeAudioData(await c.blob.arrayBuffer())); } catch { throw new Error("One of the recordings couldn't be played. Leave it out and try again."); } }
    const host = interviewClips(sid)[0], urls = [...(host._artUrls || []), ...parts.concat(host).map((c) => c._photoUrl).filter(Boolean)].filter((u, i, a) => a.indexOf(u) === i);
    const imgs = (await Promise.all(urls.map((u) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = u; })))).filter(Boolean);
    const when = new Date(parts[0].at).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const plan = filmPlan(parts.map((c, i) => ({ dur: bufs[i].duration, text: c.text || "" })), imgs.length, { title: (st && st.title) || "", who: parts[0].who || "", me: (S.me && S.me.name) || "", when });
    const cv = document.createElement("canvas"); cv.width = FILM_W; cv.height = FILM_H; const g = cv.getContext("2d");
    const dest = ac.createMediaStreamDestination(), stream = cv.captureStream(30); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2.5e6 }), chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = () => res(new Blob(chunks, { type: mime.split(";")[0] })); });
    const accent = /^#[0-9a-f]{6}$/i.test(S.color) ? S.color : "#b8532f", shots = filmShots(plan);
    const drawPic = (shot, t, alpha) => {
      g.globalAlpha = alpha; const im = shot.pic >= 0 ? imgs[shot.pic] : null, p = Math.min(1, Math.max(0, (t - shot.t0) / (FILM_SHOT + FILM_FADE)));
      if (!im) { g.fillStyle = accent; g.fillRect(0, 0, FILM_W, FILM_H); g.globalAlpha = alpha; return; }
      const k = Math.max(FILM_W / im.width, FILM_H / im.height) * (1.04 + 0.1 * p), w = im.width * k, h = im.height * k;
      const dx = (FILM_W - w) / 2 + (shots.indexOf(shot) % 2 ? -1 : 1) * 18 * (p - 0.5);
      g.drawImage(im, dx, (FILM_H - h) / 2, w, h);
    };
    const shade = (from, a) => { const gr = g.createLinearGradient(0, FILM_H * from, 0, FILM_H); gr.addColorStop(0, "rgba(18,13,9,0)"); gr.addColorStop(1, `rgba(18,13,9,${a})`); g.fillStyle = gr; g.fillRect(0, FILM_H * from, FILM_W, FILM_H * (1 - from)); g.fillStyle = "#f6efe3"; }; // text after it is cream
    const display = '800 64px "Bricolage Grotesque", "Avenir Next", system-ui, sans-serif', label = '700 22px "Avenir Next", system-ui, sans-serif', serif = 'italic 38px Georgia, "Times New Roman", serif';
    const frame = (t) => {
      g.globalAlpha = 1; g.fillStyle = "#120d09"; g.fillRect(0, 0, FILM_W, FILM_H);
      const i = Math.max(0, shots.findIndex((s, k) => t >= s.t0 && (k === shots.length - 1 || t < shots[k + 1].t0)));
      if (i > 0 && t - shots[i].t0 < FILM_FADE) { drawPic(shots[i - 1], t, 1); drawPic(shots[i], t, (t - shots[i].t0) / FILM_FADE); } else drawPic(shots[i], t, 1);
      g.globalAlpha = 1; const sc = plan.scenes.find((s) => t >= s.start && t < s.start + s.dur) || plan.scenes[plan.scenes.length - 1];
      g.fillStyle = "#f6efe3"; g.textBaseline = "alphabetic";
      if (sc.kind === "title") {
        shade(0.45, 0.85); g.font = label; g.fillStyle = "#f0b27a"; g.fillText([sc.who, sc.when].filter(Boolean).join("  ·  ").toUpperCase(), 56, 930);
        g.font = display; g.fillStyle = "#f6efe3"; wrapLines(g, sc.title || "A story", FILM_W - 112).slice(0, 4).forEach((l, k) => g.fillText(l, 56, 1010 + k * 68));
      } else if (sc.kind === "end") {
        shade(0.4, 0.92); g.font = 'italic 44px Georgia, serif'; g.fillText(sc.me ? `${sc.who}, told to ${sc.me}` : sc.who || "", 56, 1030);
        g.font = label; g.fillStyle = "#f0b27a"; g.fillText(String(sc.when).toUpperCase(), 56, 1076);
        g.fillStyle = "rgba(246,239,227,.45)"; g.fillRect(56, 1110, FILM_W - 112, 2); g.fillStyle = "#f6efe3"; g.font = '800 40px "Bricolage Grotesque", "Avenir Next", sans-serif'; g.fillText("Tell Me Again", 56, 1176);
      } else {
        const cap = sc.caps.find((c) => t >= c.t0 && t < c.t1);
        if (cap) { shade(0.55, 0.85); g.font = serif; const ls = wrapLines(g, cap.text, FILM_W - 112).slice(0, 4); ls.forEach((l, k) => g.fillText(l, 56, 1180 - (ls.length - 1 - k) * 48)); }
      }
    };
    try { await document.fonts.load(display); } catch {}
    if (ac.state === "suspended") await ac.resume();
    rec.start(1000); const t0 = ac.currentTime + 0.15;
    plan.scenes.filter((s) => s.kind === "answer").forEach((s) => { const src = ac.createBufferSource(); src.buffer = bufs[s.audio]; src.connect(dest); src.start(t0 + s.start); });
    await new Promise((res, rej) => {
      let last = -1;
      const tick = () => {
        if (signal && signal.aborted) { rej(new Error("Stopped.")); return; }
        const t = Math.max(0, ac.currentTime - t0); frame(t);
        if (Math.floor(t) !== last) { last = Math.floor(t); onProgress(Math.min(t, plan.total), plan.total); }
        if (t >= plan.total) res(); else requestAnimationFrame(tick);
      };
      tick();
    }).finally(() => { if (rec.state !== "inactive") rec.stop(); });
    const blob = await done; if (!blob.size) throw new Error("The film came out empty. Please try again.");
    return { blob, total: plan.total, ext: blob.type.includes("mp4") ? "mp4" : "webm" };
  } finally { try { await ac.close(); } catch {} }
}

function filmSheet(sid) {
  const st = storyFor(sid), parts = interviewClips(sid).filter(hasAudio); let picked = 0;
  const sel = new Set(); // the answers in order, up to about a minute and a half, and always at least one
  parts.forEach((c) => { if (!sel.size || picked + (c.dur || 0) <= FILM_DEFAULT) { sel.add(c.id); picked += c.dur || 0; } });
  const body = $(`<div class="filmsheet"><h2>Make a film</h2><p class="para" style="margin-top:8px">${esc(st && st.who ? st.who + "'s" : "Their")} voice, the pictures and the words, as a short film for your phone. It's made here and stays on this phone.</p>
    <ul class="filmparts"></ul><p class="hint" id="flen" role="status"></p><p class="err" role="status"></p><button class="cta" type="button" id="fgo">Make the film</button></div>`);
  const list = body.querySelector(".filmparts"), len = body.querySelector("#flen"), err = body.querySelector(".err"), go = body.querySelector("#fgo");
  const sync = () => { const s = parts.filter((c) => sel.has(c.id)).reduce((n, c) => n + (c.dur || 0), 0); len.textContent = sel.size ? `About ${fmtDur(s + FILM_TITLE + FILM_END)} long` : "Choose at least one answer."; go.disabled = !sel.size; };
  parts.forEach((c) => {
    const row = $(`<li><label><input type="checkbox"${sel.has(c.id) ? " checked" : ""}><span><b>${esc(isFreeQ(c.q) ? "They just talked" : c.q)}</b><em>${fmtDur(c.dur || 0)}</em></span></label></li>`);
    row.querySelector("input").onchange = (e) => { if (e.target.checked) sel.add(c.id); else sel.delete(c.id); sync(); };
    list.append(row);
  });
  if (!parts.length) { list.replaceWith($(`<p class="para">This story has no recordings to make a film from.</p>`)); go.hidden = true; }
  if (!canFilm()) { err.textContent = "This browser can't make films. Try Chrome, or Safari on an iPhone."; go.hidden = true; }
  sync();
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const close = sheet("Make a film", body); body.append(closeBtn(() => { if (ctl) ctl.abort(); close(); }));
  new MutationObserver((_, ob) => { if (!document.body.contains(body)) { ob.disconnect(); if (ctl) ctl.abort(); } }).observe(document.body, { childList: true, subtree: true }); // Escape, the backdrop, Back: any way the sheet closes stops the film
  go.onclick = async () => {
    err.textContent = ""; go.hidden = true; list.hidden = true; len.hidden = true;
    const prog = $(`<div class="filmprog"><div class="bar"><i></i></div><p class="hint" role="status">Making the film. Keep this screen open.</p></div>`); body.querySelector("h2").after(prog);
    try {
      const out = await renderFilm({ sid, ids: [...sel], signal: ctl && ctl.signal, onProgress: (t, total) => { prog.querySelector("i").style.width = `${Math.round(100 * t / total)}%`; prog.querySelector("p").textContent = `Making the film: ${fmtDur(t)} of ${fmtDur(total)}. Keep this screen open.`; } });
      const url = URL.createObjectURL(out.blob), name = `${(st && st.title || "story").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "story"}.${out.ext}`;
      const done = $(`<div class="filmdone"><video controls playsinline src="${url}"></video><button class="cta" type="button" id="fsh">Share the film</button><button class="btn" type="button" id="fsv" style="width:100%;margin-top:8px">Save the film</button><p class="hint" role="status"></p></div>`);
      prog.replaceWith(done);
      done.querySelector("#fsv").onclick = () => downloadFile(out.blob, name);
      done.querySelector("#fsh").onclick = async () => {
        const file = new File([out.blob], name, { type: out.blob.type });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: (st && st.title) || "A family story" }); } catch {} }
        else { downloadFile(out.blob, name); done.querySelector("p").textContent = "Saved. Share it from your downloads."; }
      };
      new MutationObserver((_, ob) => { if (!document.body.contains(done)) { ob.disconnect(); URL.revokeObjectURL(url); } }).observe(document.body, { childList: true, subtree: true });
    } catch (e) { prog.remove(); if (!(ctl && ctl.signal.aborted)) { err.textContent = e.message; go.hidden = false; list.hidden = false; len.hidden = false; } }
  };
}
