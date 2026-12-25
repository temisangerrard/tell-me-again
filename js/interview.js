"use strict";
// The interview: one continuous recording session. You start it once; recording runs from then on and the questions move along
// under you. "Next question" cuts the audio at that moment (a new recorder takes over the same microphone, so nothing is lost)
// and each answer is saved as its own recording with its question, ready to transcribe. No countdown, no stopping between answers.
function runInterview(stream, who, firstQ, free = false) {
  return new Promise((resolve) => {
    let curQ = firstQ, paused = false, ended = false, wake = null, endArm = 0;
    const made = [], solo = !!(selfPerson() && selfPerson().n === who); // telling your own story: no coaching meant for an asker
    const ov = $(`<div class="iv" role="dialog" aria-modal="true" aria-label="Interview in progress">
      <div class="ivtop"><div class="av" aria-hidden="true">${esc(initial(who))}</div><div class="ivwho"><span class="ivstate">Recording</span><b>${esc(who)}</b></div></div>
      <div class="ivq"><small></small><p class="q" aria-live="polite"></p><p class="tip"></p><div class="fus" role="group" aria-label="${solo ? "If you get stuck" : "If they go quiet"}"></div><button class="ivask" type="button"></button><p class="ivsay" role="status"></p></div>
      <div class="ivbar"><button class="ivnext" type="button">Next question</button><div class="ivrow"><button class="ivpause" type="button">Pause</button><div class="ivlevel"><span class="ivmeter" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="ivtime" role="timer" aria-label="Time recorded">0:00</span></div><button class="ivend" type="button">Finish</button></div></div></div>`);
    document.body.append(ov); document.body.classList.add("lock");
    const $q = (s) => ov.querySelector(s), t0 = Date.now(); let pausedTotal = 0, pausedSince = 0;
    const stopMeter = levelMeter(stream, [...ov.querySelectorAll(".ivmeter i")], () => paused); // the bars move only when the microphone hears something

    let turn = 0, shown = []; // turn: which question is up, so a late suggestion never lands on the next one
    const chips = (list) => $q(".fus").replaceChildren(...list.map((t) => { const b = $(`<button class="fu" type="button" aria-pressed="false">${esc(t)}</button>`); b.onclick = () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"); return b; }));
    const askIdle = () => { const b = $q(".ivask"); b.disabled = false; b.hidden = free || !canSuggest(); b.textContent = "Suggest a follow-up"; };
    const suggest = async () => {
      const mine = turn, say = (t) => { if (!ended && mine === turn) $q(".ivsay").textContent = t; };
      const blob = rec.heard; if (!blob) return say("Nothing to go on yet.");
      $q(".ivask").disabled = true; $q(".ivask").textContent = "Finding a question"; say("");
      try {
        const words = String((await hearWords(blob)).text || ""); if (ended || mine !== turn) return;
        const list = words.trim() ? await followUps(curQ ? curQ.q : "", words, who, [...(curQ && curQ.f || []), ...shown]) : [];
        if (ended || mine !== turn) return;
        if (list.length) { shown.push(...list); chips(list); } else say("Nothing to go on yet.");
      } catch (e) { say(e.message); }
      finally { if (!ended && mine === turn) askIdle(); }
    };
    const paint = () => {
      turn++; shown = []; $q(".ivsay").textContent = ""; askIdle();
      if (free) { $q(".ivq small").hidden = true; $q(".ivq .q").textContent = curQ ? curQ.q : "Conversation"; $q(".ivq .tip").hidden = true; $q(".fus").hidden = true; $q(".ivnext").hidden = true; $q(".ivnext").disabled = true; return; }
      const ch = curQ && CHAPTERS.find((c) => c.id === curQ.c), fu = curQ ? (curQ.f && curQ.f.length ? curQ.f : FOLLOWUPS.slice(0, 3)) : [];
      $q(".ivq small").textContent = ch ? ch.label : "";
      $q(".ivq .q").textContent = curQ ? curQ.q : "That's every question for these topics. Keep talking, or finish when you're ready.";
      $q(".ivq .tip").textContent = (!solo && curQ && curQ.tip) || "";
      chips(fu);
      ov.classList.toggle("sens", !!(curQ && curQ.sensitive));
      if (curQ && curQ.sensitive) $q(".ivq .tip").textContent = solo ? "This one can bring up hard memories. Skip it if you'd rather." : "This one can bring up hard memories. Check they're happy to go there. Skip it if not.";
      $q(".ivnext").textContent = curQ ? "Next question" : "Keep talking"; $q(".ivnext").disabled = !curQ;
    };
    const clock = setInterval(() => { if (paused) return; const s = Math.floor((Date.now() - t0 - pausedTotal) / 1000); $q(".ivtime").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 250);

    const sid = "iv-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2, 8)); // one interview, one story
    const rec = segmentRecorder(stream, { who, method: "in-person", sid, onError: () => { if (!ended) finish(); } });
    const cut = () => { // close this answer and open the next on the same microphone
      if (!free && curQ) S.asked.push(curQ.q);
      curQ = nextQuestion(); if (paused) { paused = false; pausedTotal += Date.now() - pausedSince; $q(".ivpause").textContent = "Pause"; $q(".ivstate").textContent = "Recording"; ov.classList.remove("paused"); }
      rec.cut(curQ ? curQ.q : null); save(); paint();
    };
    async function finish() {
      if (ended) return; ended = true; clearInterval(clock); stopMeter();
      if (!free && curQ) S.asked.push(curQ.q);
      const r = await rec.stop(); made.push(...r.made); save();
      stream.getTracks().forEach((t) => t.stop()); live = null; try { wake && wake.release(); } catch {}
      ov.remove(); document.body.classList.remove("lock"); resolve(made);
    }
    $q(".ivask").onclick = suggest;
    $q(".ivnext").onclick = () => { if (ended || free || !curQ) return; cut(); const n = $q(".ivnext"); n.classList.remove("pulse"); void n.offsetWidth; n.classList.add("pulse"); };
    $q(".ivpause").onclick = (e) => {
      if (ended) return; const b = e.currentTarget;
      if (!paused) { rec.pause(); paused = true; pausedSince = Date.now(); b.textContent = "Resume"; $q(".ivstate").textContent = "Paused"; ov.classList.add("paused"); }
      else { rec.resume(); paused = false; pausedTotal += Date.now() - pausedSince; b.textContent = "Pause"; $q(".ivstate").textContent = "Recording"; ov.classList.remove("paused"); }
    };
    $q(".ivend").onclick = (e) => { const b = e.currentTarget; if (Date.now() < endArm) { finish(); return; } endArm = Date.now() + 3000; b.textContent = "Tap again to finish"; setTimeout(() => { if (!ended && Date.now() >= endArm) { endArm = 0; b.textContent = "Finish"; } }, 3100); };
    try { navigator.wakeLock && navigator.wakeLock.request("screen").then((w) => { wake = w; }).catch(() => {}); } catch {}
    rec.start(curQ ? curQ.q : null); live = { mr: { set onstop(v) {}, stop() { finish(); } }, stream }; // other screens stop a live recording through this
    paint(); $q(free ? ".ivpause" : ".ivnext").focus();
  });
}
