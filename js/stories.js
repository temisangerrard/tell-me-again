"use strict";
// Your own stories, written stories and photos. A written story is a recording with no audio (an empty blob), so the
// library, backups, the magazine and the transcript editor treat it like any other. A photo rides on the story it belongs to.
const SELF = "self";
const selfPerson = () => (S.people || []).find((p) => p.rel === SELF);
function ensureSelf() {
  let p = selfPerson(); if (p) return p;
  const n = (S.me && S.me.name && S.me.name.trim()) || "Me";
  p = (S.people ||= []).find((x) => x.n.toLowerCase() === n.toLowerCase());
  if (p) p.rel = SELF; else { p = { n, born: "", rel: SELF }; S.people.unshift(p); }
  save(); return p;
}
const hasAudio = (c) => !!(c.blob && c.blob.size);
const withUrls = (c) => ({ ...c, url: URL.createObjectURL(c.blob), ...(c.photo ? { _photoUrl: URL.createObjectURL(c.photo) } : {}), ...(Array.isArray(c.art) && c.art.length ? { _artUrls: c.art.map((a) => URL.createObjectURL(a.blob)) } : {}) });
const dropUrls = (c) => { URL.revokeObjectURL(c.url); if (c._photoUrl) URL.revokeObjectURL(c._photoUrl); (c._artUrls || []).forEach((u) => URL.revokeObjectURL(u)); };

// A phone photo is 3 to 12 MB. Keep a 1600px JPEG, about 300 KB, so a family's photos still fit in one backup.
const PHOTO_MAX = 1600, PHOTO_LIMIT = 8 * 1024 * 1024;
async function shrinkPhoto(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error("Choose a photo.");
  const bmp = typeof createImageBitmap === "function" ? await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null) : null;
  if (!bmp) { if (file.size > PHOTO_LIMIT) throw new Error("That photo is too large. Choose one under 8 MB."); return file; }
  const k = Math.min(1, PHOTO_MAX / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas");
  cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("That photo couldn't be saved."))), "image/jpeg", 0.85));
}
const photoPicker = () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.hidden = true; return i; };
const PHOTO_Q = "Who's in this photo, and what was happening?";

// Write a story, with or without a photo. who: whose story it is. Resolves with the new story, or null.
function writeStory({ who, q, photo: wantPhoto } = {}) {
  return new Promise((resolve) => {
    const mine = selfPerson() && selfPerson().n === who;
    const body = $(`<div class="wstory"><h2>${wantPhoto ? "Add a photo" : "Write a story"}</h2>
      <label class="field"><span class="lbl">What it's about</span><input class="inp sm" id="wq" type="text" maxlength="200"></label>
      <div class="wphoto"><img alt="" hidden><button class="btn" id="wp" type="button">Add a photo</button></div>
      <label class="field"><span class="lbl">${mine ? "Your words" : `${esc(who)}'s words`}</span><textarea class="txt" id="wt" rows="6" maxlength="20000" placeholder="${wantPhoto ? "Who's there, where it was, what happened next" : "Write it the way it's told"}"></textarea></label>
      <p class="err" id="we" role="status"></p>
      <button class="cta" id="ws" type="button" disabled>Save the story</button>
      <button class="btn" id="wc" type="button" style="width:100%;margin-top:8px;background:transparent;color:var(--muted)">Cancel</button></div>`);
    const wq = body.querySelector("#wq"), wt = body.querySelector("#wt"), ws = body.querySelector("#ws"), we = body.querySelector("#we"), img = body.querySelector("img"), wp = body.querySelector("#wp");
    wq.value = q || (wantPhoto ? PHOTO_Q : "");
    let photo = null, done = false; const pick = photoPicker(); body.append(pick);
    const ready = () => { ws.disabled = !(wt.value.trim() || photo); };
    wt.oninput = ready;
    wp.onclick = () => pick.click();
    pick.onchange = async () => {
      const f = pick.files[0]; pick.value = ""; if (!f) return; we.textContent = "";
      try { photo = await shrinkPhoto(f); if (img.src) URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(photo); img.hidden = false; wp.textContent = "Change the photo"; }
      catch (e) { we.textContent = e.message; }
      ready();
    };
    const close = sheet(wantPhoto ? "Add a photo" : "Write a story", body);
    const finish = (v) => { if (done) return; done = true; if (img.src) URL.revokeObjectURL(img.src); close(); resolve(v); };
    body.querySelector("#wc").onclick = () => finish(null);
    ws.onclick = async () => {
      ws.disabled = true;
      const text = wt.value.trim(), at = Date.now();
      const c = { id: crypto.randomUUID ? crypto.randomUUID() : at + "-" + Math.random().toString(36).slice(2, 6), q: wq.value.trim() || (photo ? PHOTO_Q : "Free story"), who, at, dur: 0, blob: new Blob([], { type: "audio/webm" }), text, tx: "typed", txAt: at, ...(photo ? { photo } : {}) };
      const live = withUrls(c);
      try { await saveClip(live); measure("story_saved"); } catch { live._unsaved = true; }
      clips.unshift(live); S.told++; save(); finish(live);
    };
    if (wantPhoto) wp.click(); else wt.focus();
    // a sheet closed by Esc, the backdrop or Back resolves as cancelled
    new MutationObserver((_, mo) => { if (!body.isConnected) { mo.disconnect(); if (!done) { done = true; resolve(null); } } }).observe(document.body, { childList: true });
  });
}

// Photo on an existing story: add, change or remove.
function photoControls(c, onChange) {
  const wrap = $(`<div class="cphoto">${c._photoUrl ? `<img src="${c._photoUrl}" alt="Photo for this story">` : ""}<div class="cprow"><button class="lnk" id="pa" type="button">${c.photo ? "Change photo" : "Add a photo"}</button>${c.photo ? `<button class="lnk" id="pr" type="button">Remove photo</button>` : ""}</div><p class="err" role="status"></p></div>`);
  const pick = photoPicker(); wrap.append(pick);
  wrap.querySelector("#pa").onclick = () => pick.click();
  const commit = async () => { try { await saveClip(c); } catch { wrap.querySelector(".err").textContent = "The photo couldn't be saved. Download a backup before leaving."; } onChange(); };
  pick.onchange = async () => {
    const f = pick.files[0]; pick.value = ""; if (!f) return;
    try { const b = await shrinkPhoto(f); if (c._photoUrl) URL.revokeObjectURL(c._photoUrl); c.photo = b; c._photoUrl = URL.createObjectURL(b); await commit(); }
    catch (e) { wrap.querySelector(".err").textContent = e.message; }
  };
  const rm = wrap.querySelector("#pr"); if (rm) rm.onclick = async () => { if (!confirm("Remove this photo from the story?")) return; URL.revokeObjectURL(c._photoUrl); delete c.photo; delete c._photoUrl; await commit(); };
  return wrap;
}

// Share one story through the phone's own share sheet: the words, plus the audio and photo where the phone can send files.
async function shareStory(c) {
  const text = [c.who ? `${c.who}: ${c.q}` : c.q, c.text && c.text.trim()].filter(Boolean).join("\n\n");
  const files = [];
  if (typeof File === "function") {
    if (hasAudio(c)) files.push(new File([c.blob], "story.webm", { type: c.blob.type || "audio/webm" }));
    if (c.photo) files.push(new File([c.photo], "photo.jpg", { type: c.photo.type || "image/jpeg" }));
  }
  try {
    if (navigator.share) {
      const withFiles = files.length && navigator.canShare && navigator.canShare({ files });
      await navigator.share(withFiles ? { text, files } : { text }); return "Shared.";
    }
  } catch (e) { if (e && e.name === "AbortError") return ""; }
  try { await navigator.clipboard.writeText(text); return "Copied. Paste it into a message."; } catch { return "Couldn't copy. Select the words and copy them yourself."; }
}

// The three ways in: talk, write, add a photo. Used on the Sit tab for your own stories and on each person's page.
function storyActions(box, who, onTalk) {
  const row = $(`<div class="sact"><button class="cta" type="button" data-a="talk">Talk</button><button class="btn" type="button" data-a="write">Write</button><button class="btn" type="button" data-a="photo">Add a photo</button></div>`);
  row.querySelector('[data-a="talk"]').onclick = onTalk;
  const after = (c) => { if (c) renderSit(box, "Story saved on this device."); };
  const name = () => (typeof who === "function" ? who() : who);
  row.querySelector('[data-a="write"]').onclick = async () => after(await writeStory({ who: name() }));
  row.querySelector('[data-a="photo"]').onclick = async () => after(await writeStory({ who: name(), photo: true }));
  return row;
}
