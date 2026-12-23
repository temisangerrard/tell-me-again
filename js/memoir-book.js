"use strict";
// Standalone, offline HTML. Print pagination is left to the browser. Only
// browsers implementing paged margin boxes add page numbers.
async function memoirBook(groups, m, qa) {
  const rows = groups.flatMap(g => g.parts);
  const name = who => /^(storyteller|unknown|speaker|someone|you)$/i.test(who.trim()) ? "" : who.trim();
  const names = [...new Set(rows.map(p => name(p.who)).filter(Boolean))];
  const tag = (t, s) => s ? "<"+t+">"+esc(s)+"</"+t+">" : "";
  const images = new Map();
  for (const p of rows.filter(r => r.photo)) {
    const src = await dataUrl(p.photo);
    if (!SAFE_IMG.test(src)) throw new Error("Use a JPEG, PNG, GIF or WebP photo.");
    images.set(p, '<img alt="" src="'+src+'">');
  }
  const join = a => a.filter(Boolean).join("  ·  ");
  const cover = images.get(rows.find(r => r.cover)) || "";
  const chapters = groups.map((g,i) => {
    const parts = g.parts.map(p => {
      const text = (qa ? p.source : p.prose).split(/\n+/).map(x => tag("p", x.trim())).join("");
      const credit = qa ? tag("h3",join([name(p.who),isFreeQ(p.c.q) ? "" : p.c.q])) : "";
      const photo = images.has(p) ? "<figure>"+images.get(p)+tag("figcaption",p.caption)+"</figure>" : "";
      return credit + text + tag("blockquote",p.quote) + photo;
    }).join("");
    return '<article id="c'+i+'">' + (qa ? "" : tag("small",join([String(i+1).padStart(2,"0"),names.length > 1 && name(g.who)]))) + tag("h2",g.title) + parts + "</article>";
  }).join("");
  const contents = groups.length < 2 ? "" : '<nav><h2>Contents</h2><ol>'+groups.map((g,i) => '<li><a href="#c'+i+'">'+esc(g.title)+'</a></li>').join("")+'</ol></nav>';
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.Title)}</title><style>
@page{background:#fffaf0;size:A5 portrait;margin:19mm 17mm 20mm;@bottom-center{content:counter(page);font:9pt Georgia;color:#795444}}
@page:first{@bottom-center{content:none}}
*{box-sizing:border-box}
body{background:#fffaf0;color:#30291f;font:11.5pt/1.44 Georgia,"Times New Roman",serif;overflow-wrap:anywhere;margin:auto;max-width:114mm}
header{text-align:center;break-after:page;border-block:1.5pt solid #8b523b;padding:9mm 0}
small,footer{display:block;font:9pt/1.6 system-ui;letter-spacing:.13em;text-transform:uppercase;color:#83462e}
h1,h2,h3,small{break-after:avoid;font-weight:normal}
h1{font-size:2.6em;letter-spacing:-.035em;line-height:1.04;margin:12mm 0 6mm;text-wrap:balance}
header.plain h1{margin:36mm 0 16mm}
header.plain{min-height:155mm}
header.plain:after{content:"✦";display:block;color:#83462e;margin:10mm auto;font-size:18pt}
h2{font-size:1.9em;line-height:1.12;margin:3mm 0 6mm;color:#703f2b}
h3{font-style:italic;font-size:1.1em}
p{widows:3;orphans:3;margin:0;white-space:pre-wrap}
article p+p{text-indent:1.4em}
section{break-after:${contents ? 'page' : 'auto'};text-align:center;padding-top:8mm}
nav{text-align:left;margin:12mm 0}
li{padding:2mm;border-bottom:1px solid #dfceba;break-inside:avoid}
a{color:inherit;text-decoration:none}
article,aside{margin-top:8mm}
blockquote{margin:7mm 5mm;color:#80452c;font:italic 1.25em/1.4 Georgia,serif}
figure{break-inside:avoid;margin:7mm 0;text-align:center}
img{display:block;max-width:100%;max-height:108mm;margin:auto;object-fit:contain}
header img{max-height:72mm;margin:6mm auto}
figcaption{font:italic 10pt/1.4 Georgia;margin-top:2mm}
footer{margin-top:9mm;border-top:1px solid;padding-top:3mm;letter-spacing:.06em;font-size:7pt;break-before:avoid}
@media screen{body{padding:6vw;max-width:620px}h1{font-size:clamp(25px,8vw,42px)}}
@media print{body{background:transparent;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style><body><header class="${cover ? "" : "plain"}">${tag("small",m.Family)}${tag("h1",m.Title)}${tag("em",m.Subtitle)}${cover}${tag("small",join([m.Volume,m.Date]))}</header>
<section>${tag("h2",m.Title)}${tag("p",names.join(" · "))}${tag("p",m.Interviewer && "Interviewed by "+m.Interviewer)}${tag("small",m.Date)}${tag("blockquote",m.Dedication)}${contents}</section>
${chapters}${m["Closing message"] ? "<aside>"+tag("p",m["Closing message"])+"</aside>" : ""}<footer>Set with Tell Me Again</footer></body></html>`;
}
