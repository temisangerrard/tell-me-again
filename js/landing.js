"use strict";
// The landing page below the hero: how it works, the sample magazine page by page, privacy, price, questions, and one last call.
// The pages are from a magazine made for a made-up family, painted from a real test interview, and the page says so.
const SAMPLE = [
  ["cover", "The cover, painted from her words"],
  ["contents", "What's inside"],
  ["story", "Her story, in her own words"],
  ["quote", "The line the family will quote"],
  ["people", "The people in it"],
  ["interview", "The questions you asked"],
  ["next", "What to ask next time"],
];
const samplePages = (cls = "") => `<div class="mag-strip ${cls}" tabindex="0" aria-label="Sample magazine pages">${SAMPLE.map(([f, cap]) =>
  `<figure><img src="art/sample/${f}.webp" alt="${esc(cap)}" width="640" height="800" loading="lazy" decoding="async"><figcaption>${esc(cap)}</figcaption></figure>`).join("")}</div>`;

function landingBody(faqHTML) {
  return `
  <div class="lp">
    <section class="lp-how" aria-labelledby="h-how"><div class="in">
      <h2 id="h-how" data-reveal>Three steps to a magazine of their stories</h2>
      <ol class="lp-steps">
        <li data-reveal><b>Ask one good question</b><p>The app picks the question and gives you follow-ups for when they go quiet. You press record and listen.</p></li>
        <li data-reveal><b>Their answers become one story</b><p>The interview is written up in their own words. You check the names, fix anything, and add photos or paintings of the moments they describe.</p></li>
        <li data-reveal><b>Make the magazine</b><p>Pick the stories. Print it, or save it as a PDF to send to the family.</p></li>
      </ol>
    </div></section>

    <section class="lp-sample" aria-labelledby="h-sample"><div class="in">
      <h2 id="h-sample" data-reveal>What you end up with</h2>
      <p data-reveal>Seven pages from one ten-minute interview. The family is made up; the pages are made by the app.</p>
      ${samplePages()}
    </div></section>

    <section class="lp-private" aria-labelledby="h-pri"><div class="in">
      <h2 id="h-pri" data-reveal>Their voice stays in the family</h2>
      <p data-reveal>These are stories about money, health, faith, love and the hard years. They belong with the people who told them.</p>
      <ul data-reveal>
        <li><b>Her voice lives on your phone</b><span>The recordings are kept with you, and one tap saves a copy.</span></li>
        <li><b>Every word is hers</b><span>The story is built only from what she said, in her way of saying it. You check the names and change anything.</span></li>
        <li><b>Written up quietly, then gone</b><span>When you say yes, her words are sent to be written up and come straight back. Nobody keeps them or learns from them.</span></li>
        <li><b>Yours to keep or delete</b><span>Download every recording and story in one file, or delete it all in one tap.</span></li>
      </ul>
    </div></section>

    ${pricingHTML()}

    <section aria-label="Common questions" class="faqwrap">${faqHTML}</section>

    <section class="lp-end"><div class="in" data-reveal>
      <h2>Someone's still around to ask.</h2>
      <button class="cta" id="go2" type="button">Start your family</button>
    </div></section>
  </div>`;
}

// Reveal on scroll, the sample pages' buttons, and the price section.
function wireLanding(root) {
  root.classList.add("js"); wirePricing(root);
  const io = typeof IntersectionObserver === "function" ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("shown"); io.unobserve(e.target); } }), { threshold: 0.12 }) : null;
  root.querySelectorAll("[data-reveal]").forEach((n) => (io ? io.observe(n) : n.classList.add("shown")));
  setTimeout(() => root.querySelectorAll("[data-reveal]").forEach((n) => n.classList.add("shown")), 2500); // never leave anything hidden
  root.querySelectorAll(".mag-strip").forEach((s) => s.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return; e.preventDefault();
    s.scrollBy({ left: (e.key === "ArrowRight" ? 1 : -1) * s.clientWidth * 0.8, behavior: "smooth" });
  }));
}
