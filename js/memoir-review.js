"use strict";
function memoirSheet() {
  const body = $('<div class="memoir"><h2>Review the interview</h2><div class="draft"></div><label>Edition<select><option>Memoir</option><option>Original Interview</option></select></label><details><summary>Names and words to spell right</summary><label>Names, places, foods and family words (comma separated)<textarea class="guide" maxlength="1000" rows="3"></textarea></label></details><button class="btn listen" type="button" hidden></button><div class="sources"></div><p role="status"></p><button class="btn ready" type="button" hidden></button><button class="cta go" type="button"></button><button class="btn plain" type="button">Arrange without AI</button></div>');
  const close = sheet("Review the interview", body), $b = (s) => body.querySelector(s), hints = $b(".guide"), status = $b("p[role]");
  const mode = $b("select"), go = $b(".go"), ready = $b(".ready"), plain = $b(".plain"), listen = $b(".listen");
  hints.value = S.memoirHints ?? S.hints ?? "";
  const rows = [];
  let busy = false;
  const store = async (c, patch) => {
    c.edition = { ...c.edition, ...patch, revision:(c.edition?.revision || 0) + 1 };
    try { await saveClip(c); }
    catch {
      const warning = "Draft not saved. Check device storage before closing.";
      status.textContent = warning;
      const current = [...document.querySelectorAll(".memoir [role=status]")].at(-1);
      if (current) current.textContent = warning;
    }
  };
  function add(c) {
    const e = c.edition || {}, n = rows.length + 1;
    let raw = c.text || "";
    const card = $('<section><label><input type="checkbox" class="include"> Include ' + n + ' · '+esc(c.who || "")+'</label><details><summary>Source and replay</summary><p></p></details><label>Reviewed words<textarea rows="4"></textarea></label><strong></strong><label class="grp">Group under the same heading (optional)<input type="text"></label><details class="ask"><summary>Ask more or record again</summary><p></p><button class="btn suggest" type="button">Suggest a question</button> <button class="btn rec" type="button">Record another answer</button></details><label><input type="checkbox" class="accept"> Approve these words, including any flags</label></section>');
    const find = s => card.querySelector(s), include = find(".include"), accept = find(".accept"), words = find("textarea"), theme = find('[type=text]');
    find("p").textContent = [c.q, c.originalText, raw !== c.originalText ? raw : ""].filter(Boolean).join("\n");
    if (c.url) { const audio = document.createElement("audio"); audio.controls = true; audio.src = c.url; find("details").append(audio); }
    words.value = e.words ?? raw;
    if (e.transcript !== undefined && e.transcript !== raw) {
      words.before("Transcript changed. Compare your edits with the source.");
      find("details").open = true;
    }
    theme.value = e.theme || "";
    const check = () => memoirCheck(words.value, c.q, hints.value, S.lang);
    include.checked = e.include ?? !check().startsWith("Insufficient");
    // A yes belongs to these exact words and this exact flag. Change either and it has to be given again.
    const sig = () => check() + "\n" + raw + "\n" + words.value;
    const paint = () => {
      find("strong").textContent = check();
      find(".ask p").textContent = memoirFollow(memoirProse(words.value, c.q, S.lang));
      accept.checked = !!words.value.trim() && c.edition?.approved === sig();
    };
    const saveRow = () => store(c, { transcript: raw, words: words.value, theme: theme.value, include: include.checked, approved: accept.checked ? sig() : "" });
    const approve = () => { accept.checked = true; return saveRow(); };
    card.oninput = ev => {
      if (ev.target === words) { paint(); ideas = []; }
      saveRow(); sync();
    };
    let ideas = []; const asked = [];
    find(".suggest").onclick = async ev => {
      const button = ev.currentTarget, line = find(".ask p"), before = line.textContent;
      if (!ideas.length) {
        if (!words.value.trim() || !await canWriteUp() || !body.isConnected) return;
        button.disabled = true; button.textContent = "Finding a question";
        try { ideas = await followUps(c.q, words.value, c.who || "", asked); if (!ideas.length) status.textContent = "Nothing more to ask about this answer."; }
        catch (e) { status.textContent = e.message; }
        button.disabled = false; button.textContent = "Suggest a question";
      }
      if (ideas.length && line.textContent === before) { asked.push(ideas[0]); line.textContent = ideas.shift(); button.textContent = "Suggest another"; }
    };
    find(".ask .rec").onclick = async ev => {
      const button = ev.currentTarget;
      button.disabled = true;
      let stream;
      try {
        if (live || restoring || !await beforeRecording(c.who || "Storyteller", !!(selfPerson() && selfPerson().n === c.who))) return;
        stream = await navigator.mediaDevices.getUserMedia({ audio:true });
        if (!body.isConnected || live || restoring) return;
        const ids = await runInterview(stream, c.who || "", { q: find(".ask p").textContent });
        ids.forEach(id => add(clips.find(x => x.id === id)));
        if (ids.length) rows.at(-1).card.scrollIntoView();
      } catch { find(".ask p").textContent = "Couldn’t record. Check microphone access."; }
      finally { stream?.getTracks().forEach(t => t.stop()); button.disabled = false; }
    };
    if (c.photo) {
      const photo = $('<label><input type="checkbox"> Include photo and caption<input type="text" maxlength="160" placeholder="Optional caption"></label>');
      photo.lastElementChild.value = e.caption || "";
      photo.lastElementChild.oninput = () => store(c,{caption:photo.lastElementChild.value});
      const cover = $('<label><input type="radio" name="cover"> Use on cover</label>');
      cover.firstChild.disabled = true;
      photo.firstChild.onchange = () => {
        cover.firstChild.disabled = !photo.firstChild.checked;
        if (cover.firstChild.disabled) cover.firstChild.checked = false;
      };
      if (c._photoUrl) {
        const img = document.createElement("img");
        img.src = c._photoUrl;
        img.alt = "";
        img.style.maxWidth = "100%";
        card.append(img);
      }
      card.append(cover,photo);
    }
    const setText = (t) => { raw = c.text || ""; words.value = t; find("p").textContent = [c.q, raw].filter(Boolean).join("\n"); paint(); };
    rows.push({ c, card, n, include, accept, words, theme, paint, check, approve, saveRow, setText });
    $b(".sources").append(card);
    paint(); sync();
  }
  const waiting = () => rows.filter((r) => hasAudio(r.c) && !r.c.text && !r.words.value.trim());
  const toApprove = () => rows.filter((r) => r.include.checked && !r.accept.checked && r.check() === "Ready");
  function sync() {
    const qa = !!mode.selectedIndex, selected = rows.filter(r => r.include.checked), open = selected.filter((r) => !r.accept.checked), n = toApprove().length, w = waiting().length;
    const blocked = busy || !selected.length || !!open.length || selected.some((r) => !(qa ? r.words.value.trim() : memoirProse(r.words.value, r.c.q, S.lang)));
    go.disabled = plain.disabled = blocked;
    go.textContent = qa ? "Review interview" : S.memoir ? "Write it again" : "Write the memoir";
    plain.hidden = qa;
    ready.hidden = !n; ready.disabled = busy; ready.textContent = "Approve " + n + " ready " + (n === 1 ? "answer" : "answers");
    listen.hidden = !w; listen.disabled = busy; listen.textContent = w === 1 ? "Transcribe with AI" : "Transcribe " + w + " recordings with AI";
    const flagged = open.length - n, out = rows.length - selected.length;
    if (!busy) status.textContent = [flagged ? flagged + (flagged === 1 ? " answer needs" : " answers need") + " checking" : "", out ? out + " left out" : ""].filter(Boolean).join(" · ");
    body.querySelectorAll(".grp").forEach((x) => { x.hidden = qa; });
  }
  // Every answer, chosen or not, so a saved draft can say when one it used has been left out.
  const collect = () => rows.map(({ c, n, words, theme, card, include, accept }) => {
    const photo = c.photo && include.checked && card.lastElementChild.firstElementChild.checked;
    return { c, n, who: c.who || "", source: words.value.trim(), theme: theme.value.trim(), chosen: include.checked && accept.checked, photo: photo && c.photo,
      cover: photo && card.querySelector("[type=radio]").checked, caption: photo ? card.lastElementChild.lastElementChild.value : "" };
  });
  const openDraft = () => { const all = collect(); memoirEditor(memoirGroups(all), { ai: true, all, store }); };
  function draft() {
    $b(".draft").replaceChildren();
    if (!S.memoir) return;
    const b = $('<button class="btn" type="button">Open your draft</button>'); b.onclick = openDraft; $b(".draft").append(b);
  }
  mode.onchange = sync;
  hints.oninput = () => { S.memoirHints = hints.value; save(); rows.forEach(r => r.paint()); sync(); };
  ready.onclick = async () => { const list = toApprove(); const saved = list.map((r) => r.approve()); sync(); await Promise.all(saved); };
  listen.onclick = async () => {
    if (busy || !await canWriteUp() || !body.isConnected) return;
    busy = true; sync();
    const list = waiting(); let failed = "";
    for (const [i, r] of list.entries()) {
      if (txBusy.has(r.c.id)) continue;
      status.textContent = "Listening to answer " + (i + 1) + " of " + list.length;
      txBusy.add(r.c.id);
      try { await transcribeClip(r.c); r.setText(r.c.text); r.include.checked = !r.check().startsWith("Insufficient"); }
      catch (error) { failed = error.message; break; }
      finally { txBusy.delete(r.c.id); }
    }
    busy = false; sync(); if (failed) status.textContent = failed;
  };
  plain.onclick = () => {
    const all = collect(), data = all.filter((r) => r.chosen).map((r) => {
      const e = r.c.edition || {};
      return { ...r, from: [r], photos: r.photo ? [r] : [], prose: e.draft ?? memoirProse(r.source, r.c.q, S.lang), stale: e.draft != null && e.basis !== r.source };
    });
    memoirEditor(memoirChapters(data), { all, store });
  };
  go.onclick = async () => {
    const all = collect(), chosen = all.filter((r) => r.chosen);
    if (mode.selectedIndex) return memoirEditor([{ title:"Original Interview", parts: chosen.map((r) => ({ ...r, from: [r], photos: r.photo ? [r] : [], prose: r.source })) }], { qa: true, all, store });
    if (busy || (S.memoir?.edited && !confirm("Write the memoir again? Your edits to its chapters will be replaced."))) return;
    if (!await canWriteUp() || !body.isConnected) return;
    busy = true; sync();
    const w = $('<div class="writing" role="status" aria-live="polite"><div class="pen" aria-hidden="true"></div><h2>Writing the memoir</h2><p class="step">Looking for names</p><p class="hint">This can take a minute. Keep this screen open.</p></div>'), spinner = [...w.childNodes];
    const kids = [...body.children]; kids.forEach((k) => { k.hidden = true; }); body.append(w);
    let failed = "";
    try {
      const found = await memoirNames(chosen);
      if (found.length && body.isConnected) {
        const fixes = await checkNames(w, found, null, { text: chosen.map((r) => r.source).join(" "), label: "Write the memoir" });
        S.memoirWords = [...new Set([...(S.memoirWords || []), ...found.map((x) => x.heard), ...fixes.map((f) => f.to)])].slice(-500);
        addHints(fixes); save(); w.replaceChildren(...spinner);
        for (const d of chosen) {
          const t = fixes.reduce((s, f) => s.replace(nameRe(f.heard), (_, pre) => pre + f.to), d.source);
          if (t === d.source) continue;
          d.source = t; const r = rows.find((x) => x.c === d.c); r.words.value = t; await r.approve(); r.paint();
        }
      }
      w.querySelector(".step").textContent = "Arranging " + chosen.length + (chosen.length === 1 ? " answer" : " answers") + " into chapters";
      await writeMemoir(chosen);
    } catch (e) { failed = e.message; }
    w.remove(); kids.forEach((k) => { k.hidden = false; }); busy = false; draft(); sync();
    if (failed) status.textContent = failed; else if (body.isConnected) openDraft();
  };
  clips.slice().sort((a,b) => a.at-b.at).forEach(add);
  body.append(closeBtn(close)); draft(); sync();
}
function memoirEditor(groups, { qa = false, ai = false, all, store }) {
  const body = $('<div class="memoir"><h2>Review your book</h2><div class="fields"></div><div class="chapters"></div><p class="leftout"></p><label><input class="permission" type="checkbox"> I’ve read every page and have permission to publish these words and pictures.</label><button disabled class="cta" type="button">Preview book</button><p role="status"></p></div>');
  const close = sheet("Review your book", body), go = body.querySelector(".cta"), meta = {}, permission = body.querySelector(".permission"), status = body.querySelector("p[role]");
  body.append(closeBtn(close));
  const family = famName(S.name), who = [...new Set(groups.flatMap((g) => g.parts.map((p) => p.who)))];
  const start = {
    Title: ai && S.memoir.title ? S.memoir.title : who.length === 1 && who[0] ? who[0] + ", in their own words" : "Our stories",
    Family: family ? "The " + family + (/s$/i.test(family) ? "es" : "s") : "", Volume: "Volume One",
    Date: new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" })
  };
  for (const key of ["Title","Family","Subtitle","Interviewer","Date","Volume","Dedication","Closing message"]) {
    const field = $('<label>'+key+'<input type="text" maxlength="160"></label>');
    meta[key] = field.querySelector("input");
    meta[key].value = S.bookDetails?.[key] ?? start[key] ?? "";
    field.oninput = () => { (S.bookDetails ||= {})[key] = meta[key].value; save(); };
    body.querySelector(".fields").append(field);
  }
  const edited = () => { S.memoir.edited = true; save(); };
  for (const g of groups) {
    const section = $('<section><label>Chapter heading<input type="text" maxlength="120"></label><div></div></section>'), title = section.querySelector("input");
    // A heading typed for the offline arrangement only comes back when the same answers are together again.
    const kept = !qa && !ai && g.parts[0].c.edition?.heading;
    title.value = g.theme || (kept && g.parts.every((p) => p.c.edition?.heading === kept) ? kept : g.title);
    title.parentElement.hidden = qa;
    g.title = title.value;
    title.oninput = () => {
      g.title = title.value.trim();
      if (ai) { g.saved.title = g.title; edited(); } else g.parts.forEach((p) => store(p.c, { heading: g.title }));
    };
    for (const p of g.parts) {
      const nums = p.from.map((r) => r.n), part = $('<div class="part"><details><summary>'+(nums.length > 1 ? "Answers " : "Answer ")+nums.join(", ")+' · '+esc(p.who)+'</summary></details><p class="unsaid"></p><label>Passage<textarea rows="5"></textarea></label><button class="btn undo" type="button">Undo my edits</button><button class="btn drop" type="button">Remove passage</button><label>Pull quote<input type="text"></label></div>');
      const area = part.querySelector("textarea"), undo = part.querySelector(".undo"), drop = part.querySelector(".drop"), quote = part.querySelector("input"), log = part.querySelector("details"), unsaid = part.querySelector(".unsaid");
      for (const r of p.from) {
        const text = document.createElement("p"); text.textContent = [r.c.q, r.source].filter(Boolean).join("\n"); log.append(text);
        if (r.c.url) { const audio = document.createElement("audio"); audio.controls = true; audio.preload = "none"; audio.src = r.c.url; log.append(audio); }
      }
      area.rows = Math.min(16, Math.max(4, p.prose.split("\n").reduce((n, x) => n + Math.ceil((x.length + 1) / 36), 0)));
      area.value = p.prose; quote.value = p.quote || "";
      if (qa) { log.open = true; area.parentElement.hidden = true; }
      if (p.blocked) area.before("An answer behind this passage is left out or not approved. Approve it, or remove the passage.");
      else if (p.stale) area.before("The answer changed after this was written. Compare the two.");
      if (p.blocked || p.stale) log.open = true;
      area.readOnly = undo.hidden = quote.parentElement.hidden = qa; drop.hidden = !ai;
      const look = () => {
        const extra = ai ? memoirUnsaid(p.prose, p.from.map((r) => r.c.q + " " + r.source).join(" ") + " " + p.who) : [];
        unsaid.textContent = extra.length ? "Not in the recording: " + extra.join(", ") : ""; unsaid.hidden = !extra.length;
        undo.hidden = qa || p.prose === (ai ? p.saved.ai : memoirProse(p.source, p.c.q, S.lang));
      };
      area.oninput = () => {
        p.prose = area.value.trim(); look();
        if (ai) { p.saved.text = p.prose; edited(); } else store(p.c, { draft: p.prose, basis: p.source });
      };
      undo.onclick = () => {
        if (!confirm("Put this passage back to how it was first written?")) return;
        area.value = ai ? p.saved.ai : memoirProse(p.source, p.c.q, S.lang);
        area.dispatchEvent(new Event("input",{bubbles:true}));
      };
      drop.onclick = () => {
        if (!confirm("Remove this passage from the memoir? The recording stays.")) return;
        g.parts.splice(g.parts.indexOf(p), 1); g.saved.parts.splice(g.saved.parts.indexOf(p.saved), 1); part.remove();
        if (!g.parts.length) { groups.splice(groups.indexOf(g), 1); S.memoir.chapters.splice(S.memoir.chapters.indexOf(g.saved), 1); section.remove(); }
        edited(); permission.checked = false; sync();
      };
      quote.oninput = () => { p.quote = quote.value.trim(); if (ai) { g.saved.quote = p.quote; save(); } };
      look();
      section.querySelector("div").append(part);
    }
    section.oninput = () => { permission.checked = false; }; // read it again after a change
    body.querySelector(".chapters").append(section);
  }
  const left = ai ? all.filter((r) => r.chosen && !groups.some((g) => g.parts.some((p) => p.from.includes(r)))) : [];
  body.querySelector(".leftout").textContent = left.length ? "Not used in the memoir: " + (left.length > 1 ? "answers " : "answer ") + left.map((r) => r.n).join(", ") : "";
  function sync() {
    const lost = groups.some(g => g.parts.some(p => p.quote && !p.prose.includes(p.quote)));
    go.disabled = !groups.length || !meta.Title.value.trim() || !permission.checked || lost || groups.some(g => !g.title || g.parts.some(p => !p.prose || p.blocked));
    status.textContent = lost ? "Copy the quote exactly from its passage." : "";
  }
  body.oninput = sync;
  go.onclick = async () => {
    try {
      const html = await memoirBook(groups, Object.fromEntries(Object.entries(meta).map(([k,v]) => [k,v.value.trim()])), qa);
      if (!go.disabled) publicationPreview(html, "Book");
    } catch (e) { status.textContent = e.message; }
  };
}
