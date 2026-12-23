"use strict";
// The landing page below the hero: bold colour blocks you scroll through, a small cast of animated characters and the sample
// book. Nothing here makes a sound or leaves the page.

// ---- the cast: soft 3D characters modelled and rendered in Blender (tools/blender/), each a short looping animation with transparency.
// A still of the first frame is used instead when the visitor has asked their device to reduce motion.
const WHO = { gran: "Grandma", dad: "Dad", aunty: "Aunty", mum: "Mum", kid: "A child", pebble: "Pebble, the bot" };
function cast(k, { size = 190, d = 0, cls = "" } = {}) {
  return `<picture class="ch3d ${cls}" style="--d:${d}s;width:${size}px"><source media="(prefers-reduced-motion: reduce)" srcset="art/characters/${k}-still.webp"><img src="art/characters/${k}.webp" alt="${WHO[k]}" width="320" height="320" loading="lazy" decoding="async"></picture>`;
}

function landingBody(faqHTML) {
  const rows = ["Where did you grow up?", "Who chose your name?", "What did Sunday smell like?", "What's the first thing you cooked?", "Who taught you to dance?", "What did you want to be?"];
  const band = rows.map((r) => `<span>${esc(r)}</span><i aria-hidden="true">●</i>`).join("");
  return `
  <div class="lp">
    <div class="marquee blk coral" aria-hidden="true"><div class="track">${band}${band}</div></div>

    <section class="blk honey sit" aria-labelledby="h-sit">
      <div class="in"><div class="copy" data-reveal><span class="kick">01 Sit</span><h2 id="h-sit">Ask one good question.</h2>
        <p>Each question is written to get a story. Press record, then stay quiet: the pause does the work. If they go quiet, the follow-ups written for that question are right there.</p>
        <ul class="tick"><li>A question for every topic: names, home, food, work, love, faith</li><li>Follow-ups and a coaching line for whoever is asking</li><li>Recorded on your phone, and it stays there</li></ul></div>
        <div class="scene" data-reveal>
          <div class="talkers">${cast("gran", { size: 230 })}${cast("kid", { size: 170 })}</div>
          <div class="bubble q"><small>Question</small>What did Sunday smell like?</div>
          <div class="bubble a"><small>Her answer</small>Pepper soup, and her perfume.</div>
          <svg class="bars" viewBox="0 0 240 40" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<rect x="${i * 6}" y="${20 - (6 + ((i * 7) % 5) * 3)}" width="3.4" rx="1.7" height="${12 + ((i * 7) % 5) * 6}" style="--i:${i}"/>`).join("")}</svg>
        </div></div>
    </section>

    <section class="blk ink bookblk" aria-labelledby="h-book">
      <div class="in col"><div class="copy wide" data-reveal><span class="kick">What you get</span><h2 id="h-book">A book made of their own words.</h2>
        <p>This is a made-up family, to show you. Every page is built from things you record: the voices, the questions, the recipes and the sayings. Turn the pages.</p></div>
        <div class="book" id="sample-book" data-reveal></div>
        <div class="bookfacts" data-reveal><div><b>Their words</b><span>Quotes come straight from the recording, checked and fixed by you.</span></div><div><b>Their voices</b><span>Every story keeps its recording, so you can hear it again.</span></div><div><b>Your pick</b><span>Choose which stories go in. Print it or save it as a PDF.</span></div></div></div>
    </section>

    <section class="blk sky own" aria-labelledby="h-own">
      <div class="in"><div class="copy" data-reveal><span class="kick">02 Your own stories</span><h2 id="h-own">Tell it in your own words.</h2>
        <p>Pick a question and talk. Add the photo that goes with it. Every story is saved in your voice and your words.</p>
        <ol class="steps"><li>Talk, or type it</li><li>Add a photo</li><li>Share it with the family</li></ol></div>
        <div class="scene" data-reveal>${cast("gran", { size: 260 })}</div></div>
    </section>

    <section class="blk leaf family" aria-labelledby="h-fam">
      <div class="in col"><div class="copy wide" data-reveal><span class="kick">03 Family</span><h2 id="h-fam">See who needs a story next.</h2>
        <p>Add everyone you love. The app picks who to ask next, and the question to ask them.</p></div>
        <div class="roster" data-reveal>
          ${[["gran", "Grandma", 8], ["dad", "Dad", 5], ["aunty", "Aunty", 3], ["mum", "Mum", 6], ["kid", "Ife", 1]].map(([k, n, c], i) => `<div class="mem">${cast(k, { size: 150 })}<b>${n}</b><svg class="rg" viewBox="0 0 34 34" aria-label="${c} of 10 topics"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(29,29,31,.2)" stroke-width="4"/><circle class="fill" cx="17" cy="17" r="14" fill="none" stroke="#1d1d1f" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(c / 10 * 88).toFixed(1)} 88" transform="rotate(-90 17 17)"/></svg></div>`).join("")}
        </div></div>
    </section>

    <section class="blk ink private" aria-labelledby="h-pri">
      <div class="in"><div class="copy" data-reveal><span class="kick">Private by design</span><h2 id="h-pri">Your recordings stay with you.</h2>
        </div>
        <ul class="pri" data-reveal><li><b>Recordings stay on your phone</b><span>Your family's voices, kept by your family.</span></li><li><b>Text when you ask for it</b><span>Turn any recording into words in one tap.</span></li><li><b>Download it all</b><span>One tap, under Family.</span></li><li><b>Yours to delete</b><span>One tap, any time.</span></li></ul></div>
    </section>

    <section class="how2" aria-label="How Tell Me Again works"><div class="in"><h2 data-reveal>How it works</h2>
      <ol class="hw"><li data-reveal><span>01</span><b>Sit with someone you love.</b><p>Or sit on your own and tell your story.</p></li><li data-reveal><span>02</span><b>Follow a good question.</b><p>Choose topics. Use the follow-ups to find the story behind the first answer.</p></li><li data-reveal><span>03</span><b>Keep their own words.</b><p>Save the recording. Turn it into text if you choose, then check and fix the names and places.</p></li><li data-reveal><span>04</span><b>Make the book.</b><p>Pick the stories that go in. Print it or save it as a PDF.</p></li></ol></div></section>

    ${pricingHTML()}

    <section aria-label="Common questions" class="faqwrap">${faqHTML}</section>

    <section class="blk coral endblk"><div class="in col center" data-reveal><div class="cast">${cast("gran", { size: 210 })}${cast("aunty", { size: 210 })}${cast("mum", { size: 210 })}${cast("dad", { size: 210 })}${cast("kid", { size: 190 })}</div><h2>Someone's still around to ask.</h2><button class="cta" id="go2" type="button">Start your family</button></div></section>
  </div>`;
}

// ---- reveal on scroll; the sample book runs only while on screen
function wireLanding(root) {
  root.classList.add("js"); let reported = false; wirePricing(root);
  const io = typeof IntersectionObserver === "function" ? new IntersectionObserver((es) => { reported = true; es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("shown"); io.unobserve(e.target); } }); }, { threshold: 0.12 }) : null;
  root.querySelectorAll("[data-reveal]").forEach((n) => (io ? io.observe(n) : n.classList.add("shown")));
  const lp = io ? new IntersectionObserver((es) => { reported = true; es.forEach((e) => { const r = e.target.__run; if (r) r(e.isIntersecting); }); }, { threshold: 0.15 }) : null;
  // If the browser never reports anything (some embedded views), fall back to checking on scroll so nothing stays hidden.
  const sweep = () => {
    if (!root.isConnected) { window.removeEventListener("scroll", sweep); window.removeEventListener("resize", sweep); return; }
    const vh = window.innerHeight || 800;
    root.querySelectorAll("[data-reveal]:not(.shown)").forEach((n) => { if (n.getBoundingClientRect().top < vh * 0.92) n.classList.add("shown"); });
    root.querySelectorAll(".demo, #sample-book").forEach((n) => { const r = n.getBoundingClientRect(); if (!n.__run || (r.width === 0 && r.height === 0)) return; /* no layout: can't tell, leave it as it is */ n.__run(r.bottom > 0 && r.top < vh); });
  };
  setTimeout(() => { if (!reported && root.isConnected) { window.addEventListener("scroll", sweep, { passive: true }); window.addEventListener("resize", sweep); sweep(); } }, 1200);
  const book = root.querySelector("#sample-book"); if (book) { wireBook(root); if (lp) lp.observe(book); else if (book.__run) book.__run(true); }
}

