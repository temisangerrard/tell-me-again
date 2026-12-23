"use strict";
function memoirSheet() {
  const body = $('<div class="memoir"><h2>Review the interview</h2><label>Edition<select><option>Memoir</option><option>Original Interview</option></select></label><details><summary>Local spelling guide</summary><label>Region, languages, names, places, foods and family words (comma separated)<textarea maxlength="1000" rows="3"></textarea></label></details><div class="sources"></div><p role="status"></p><button class="cta">Review chapters</button></div>');
  const close = sheet("Review the interview", body), hints = body.querySelector("textarea"), status = body.querySelector("p");
  const mode = body.querySelector("select"), go = body.querySelector(".cta");
  hints.value = S.memoirHints ?? S.hints ?? "";
  const rows = [];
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
    const card = $('<section><label><input type="checkbox" class="include" checked> Include ' + n + ' · '+esc(c.who || "")+'</label><details><summary>Source and replay</summary><p></p></details><label>Reviewed words<textarea rows="4"></textarea></label><strong></strong><label>Group under the same heading (optional)<input type="text"></label><details class="ask"><summary>Ask more or record again</summary><p></p><button class="btn">Record another answer</button></details><label><input type="checkbox" class="accept"> Approve these words, including any flags</label></section>');
    const find = s => card.querySelector(s), include = find(".include"), accept = find(".accept"), words = find("textarea"), theme = find('[type=text]');
    find("p").textContent = [c.q, c.originalText, raw !== c.originalText ? raw : ""].filter(Boolean).join("\n");
    if (!raw && hasAudio(c)) {
      const tx = $('<button class="btn">Transcribe with AI</button>');
      tx.onclick = async () => {
        if (txBusy.has(c.id) || !await canWriteUp() || !body.isConnected) return;
        tx.disabled = true;
        txBusy.add(c.id);
        try {
          await transcribeClip(c);
          raw = c.text;
          find("p").textContent = [c.q,raw].join("\n");
          if (!words.value.trim()) words.value = raw;
          update();
          tx.remove();
        } catch (error) { status.textContent = error.message; }
        finally { txBusy.delete(c.id); tx.disabled = false; }
      };
      words.parentElement.before(tx);
    }
    if (c.url) { const audio = document.createElement("audio"); audio.controls = true; audio.src = c.url; find("details").append(audio); }
    words.value = e.words ?? raw;
    if (e.transcript !== undefined && e.transcript !== raw) {
      words.before("Transcript changed. Compare your edits with the source.");
      find("details").open = true;
    }
    theme.value = e.theme || "";
    include.checked = e.include !== false;
    const update = () => {
      accept.checked = false;
      find("strong").textContent = memoirCheck(words.value, c.q, hints.value);
      find(".ask p").textContent = memoirFollow(memoirProse(words.value,c.q));
      sync();
    };
    card.oninput = ev => {
      if (ev.target !== accept) update();
      sync();
      store(c, { transcript: raw, words: words.value, theme: theme.value, include: include.checked });
    };
    find(".ask button").onclick = async ev => {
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
    rows.push({ c, card, n, include, accept, words, theme, update });
    body.querySelector(".sources").append(card);
    update();
  }
  function sync() {
    const selected = rows.filter(r => r.include.checked);
    go.disabled = !selected.length || selected.some(r => !r.accept.checked || !(mode.selectedIndex ? r.words.value.trim() : memoirProse(r.words.value, r.c.q)));
    go.textContent = mode.selectedIndex ? "Review interview" : "Review chapters";
  }
  mode.onchange = sync;
  hints.oninput = () => { S.memoirHints = hints.value; save(); rows.forEach(r => r.update()); };
  clips.slice().sort((a,b) => a.at-b.at).forEach(add);
  body.append(closeBtn(close));
  go.onclick = () => {
    const qa = !!mode.selectedIndex;
    const data = rows.filter(r => r.include.checked).map(({ c, n, words, theme, card }) => {
      const e = c.edition || {}, source = words.value.trim(), photo = c.photo && card.lastElementChild.firstElementChild.checked;
      return { c, n, source, who: c.who || "", theme: theme.value.trim(), photo: photo && c.photo,
        cover: photo && card.querySelector("[type=radio]").checked, caption: photo ? card.lastElementChild.lastElementChild.value : "",
        prose: qa ? source : e.draft ?? memoirProse(source,c.q), stale: !qa && e.draft != null && e.basis !== source };
    });
    const groups = qa ? [{ title:"Original Interview", parts:data }] : memoirChapters(data);
    memoirEditor(groups, qa, store);
  };
}
function memoirEditor(groups, qa, store) {
  const body = $('<div class="memoir"><h2>Review your book</h2><p>Local drafts use your reviewed words. Check every passage against its source.</p><div class="fields"></div><div class="chapters"></div><label><input class="permission" type="checkbox"> I have permission to publish these words and pictures.</label><button disabled class="cta">Preview book</button><p role="status"></p></div>');
  const close = sheet("Review your book", body), go = body.querySelector(".cta"), meta = {};
  body.append(closeBtn(close));
  for (const key of ["Title","Family","Subtitle","Interviewer","Date","Volume","Dedication","Closing message"]) {
    const field = $('<label>'+key+'<input type="text" maxlength="160"></label>');
    meta[key] = field.querySelector("input");
    meta[key].value = S.bookDetails?.[key] ?? (key === "Family" ? famName(S.name) : key === "Title" ? groups[0].title : "");
    field.oninput = () => { (S.bookDetails ||= {})[key] = meta[key].value; save(); };
    body.querySelector(".fields").append(field);
  }
  for (const g of groups) {
    const section = $('<section><label>Chapter heading<input type="text" maxlength="120"></label><div></div><label><input type="checkbox"> Approve chapter</label></section>');
    const title = section.querySelector("input"), ok = section.querySelector("[type=checkbox]");
    title.value = g.theme || (!qa && g.parts[0].c.edition?.heading) || g.title;
    title.parentElement.hidden = qa;
    title.oninput = () => { g.title = title.value.trim(); store(g.parts[0].c,{ heading:g.title }); };
    g.title = title.value;
    g.ok = ok;
    ok.onchange = () => {
      if (!ok.checked || qa) return;
      for (const part of g.parts) store(part.c,{draft:part.prose, basis:part.source, heading:g.title});
    };
    for (const p of g.parts) {
      const part = $('<div><details><summary>Source '+p.n+' · '+esc(p.who)+'</summary><p></p></details><label>Passage<textarea rows="5"></textarea></label><button class="btn">Regenerate passage</button><label>Pull quote<input type="text"></label></div>');
      part.querySelector("p").textContent = [p.c.q,p.source].join("\n");
      const area = part.querySelector("textarea"), reset = part.querySelector("button"), quote = part.querySelector("input");
      area.value = p.prose;
      if (qa) {
        part.querySelector("details").open = true;
        area.parentElement.hidden = true;
      }
      if (p.stale) area.before("Source changed. Compare the saved draft with the reviewed words.");
      area.readOnly = reset.hidden = quote.parentElement.hidden = qa;
      area.oninput = () => { p.prose = area.value.trim(); store(p.c,{ draft:p.prose, basis:p.source }); };
      reset.onclick = () => {
        if (!confirm("Replace this passage with a new draft from the reviewed words?")) return;
        area.value = memoirProse(p.source,p.c.q);
        area.dispatchEvent(new Event("input",{bubbles:true}));
      };
      quote.oninput = () => { p.quote = quote.value.trim(); };
      section.querySelector("div").append(part);
    }
    section.oninput = ev => { if (ev.target !== ok) ok.checked = false; };
    body.querySelector(".chapters").append(section);
  }
  body.oninput = () => {
    go.disabled = !meta.Title.value.trim() || !body.querySelector(".permission").checked ||
      groups.some(g => !g.ok.checked || !g.title || g.parts.some(p => !p.prose || (p.quote && !p.prose.includes(p.quote))));
    body.querySelector("p[role]").textContent = groups.some(g => g.parts.some(p => p.quote && !p.prose.includes(p.quote))) ? "Copy the quote exactly from its passage." : "";
  };
  go.onclick = async () => {
    try {
      const html = await memoirBook(groups, Object.fromEntries(Object.entries(meta).map(([k,v]) => [k,v.value.trim()])), qa);
      if (!go.disabled) publicationPreview(html, "Book");
    } catch (e) { body.querySelector("p[role]").textContent = e.message; }
  };
}
