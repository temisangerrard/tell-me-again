"use strict";
// Standalone, offline HTML. Print pagination is left to the browser. Only
// browsers implementing paged margin boxes add page numbers.
async function memoirBook(groups, m, qa) {
  const rows = groups.flatMap(g => g.parts), pics = p => p.photos || (p.photo ? [p] : []), all = rows.flatMap(pics);
  const name = who => /^(storyteller|unknown|speaker|someone|you)$/i.test(who.trim()) ? "" : who.trim();
  const names = [...new Set(rows.map(p => name(p.who)).filter(Boolean))];
  const tag = (t, s) => s ? "<"+t+">"+esc(s)+"</"+t+">" : "";
  const images = new Map();
  for (const p of all) {
    const src = await dataUrl(p.photo);
    if (!SAFE_IMG.test(src)) throw new Error("Use a JPEG, PNG, GIF or WebP photo.");
    images.set(p, '<img alt="" src="'+src+'">');
  }
  const join = a => a.filter(Boolean).join("  ·  ");
  const cover = images.get(all.find(r => r.cover)) || "";
  const chapters = groups.map((g,i) => {
    const parts = g.parts.map(p => {
      const text = (qa ? p.source : p.prose).split(/\n+/).map(x => tag("p", x.trim())).join("");
      const credit = qa ? tag("h3",join([name(p.who),isFreeQ(p.c.q) ? "" : p.c.q])) : "";
      const photo = pics(p).filter(x => !x.cover || x.caption).map(x => "<figure>"+images.get(x)+tag("figcaption",x.caption)+"</figure>").join("");
      return credit + text + tag("blockquote",p.quote) + photo;
    }).join("");
    return '<article id="c'+i+'"'+(qa || (g.parts[0].prose || '').split(/\n/)[0].length < 90 ? '' : ' class="told"')+'>' + (qa ? "" : tag("small",join([String(i+1).padStart(2,"0"),names.length > 1 && name(g.who)]))) + tag("h2",g.title) + parts + "</article>";
  }).join("");
  const contents = groups.length < 2 ? "" : '<nav><h2>Contents</h2><ol>'+groups.map((g,i) => '<li><a href="#c'+i+'">'+esc(g.title)+'</a></li>').join("")+'</ol></nav>';
  // The family leads the cover and the book's own title sits under it. With no family name, the title takes its place.
  const lead = m.Family || m.Title, under = m.Family ? m.Title : "";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.Title)}</title><style>
@page{background:#fffaf0;size:A5 portrait;margin:19mm 17mm 20mm;@bottom-center{content:counter(page);font:9pt Georgia;color:#5c5347}}
@page:first{@bottom-center{content:none}}
*{box-sizing:border-box}
body{background:#fffaf0;color:#26211a;font:11.5pt/1.5 "Iowan Old Style","Palatino Linotype",Georgia,"Times New Roman",serif;overflow-wrap:anywhere;margin:auto;max-width:114mm;hanging-punctuation:first}
header{text-align:center;break-after:page;border:.6pt solid #8f3f22;outline:.6pt solid #8f3f22;outline-offset:-2.2mm;padding:12mm 8mm;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:168mm}
header h1{font-size:3.1em;letter-spacing:-.02em;line-height:1.04;margin:0;text-wrap:balance}
header.long h1{font-size:2.3em}
header h1:after{content:"";display:block;width:16mm;border-top:1.4pt solid #8f3f22;margin:8mm auto}
header em{display:block;font-size:1.55em;line-height:1.25;text-wrap:balance}
header p{margin-top:4mm}
header small{margin-top:16mm}
small,footer{display:block;font:8.5pt/1.6 system-ui;letter-spacing:.13em;text-transform:uppercase;color:#5c5347}
h1,h2,h3,small{break-after:avoid;font-weight:normal}
h2{font-size:1.95em;line-height:1.12;letter-spacing:-.01em;margin:2mm 0 6mm;text-wrap:balance}
h3{font-style:italic;font-size:1.1em}
article small{color:#8f3f22}
p{widows:3;orphans:3;margin:0;white-space:pre-wrap}
article p+p{text-indent:1.4em}
article.told p:first-of-type:first-letter{float:left;font-size:3.35em;line-height:.8;padding:.06em .07em 0 0;color:#8f3f22}
section{break-after:${contents ? 'page' : 'auto'};text-align:center;padding-top:8mm}
nav{text-align:left;margin:14mm 0}
nav h2{font-size:1.4em}
ol{list-style:none;padding:0;margin:0;counter-reset:c}
li{padding:2.6mm 0;border-bottom:.5pt solid #dccfba;break-inside:avoid;counter-increment:c}
li:before{content:counter(c,decimal-leading-zero);font:8.5pt system-ui;letter-spacing:.1em;color:#8f3f22;display:inline-block;width:10mm}
a{color:inherit;text-decoration:none}
article,aside{margin-top:13mm}
section + article{margin-top:0}
aside{text-align:center;font-style:italic;break-inside:avoid}
blockquote{margin:8mm 6mm;font:italic 1.3em/1.4 "Iowan Old Style","Palatino Linotype",Georgia,serif;text-align:center;break-inside:avoid;text-wrap:balance}
figure{break-inside:avoid;margin:7mm 0;text-align:center}
img{display:block;max-width:100%;max-height:108mm;margin:auto;object-fit:contain}
header img{max-height:78mm;margin:9mm auto 0}
figcaption{font:italic 10pt/1.4 Georgia;margin-top:2mm}
footer{margin-top:13mm;text-align:center;letter-spacing:.06em;font-size:7pt;break-before:avoid}
@media screen{body{padding:6vw;max-width:620px}header{min-height:130vw}header h1{font-size:clamp(30px,10vw,56px)}}
@media screen and (min-width:620px){header{min-height:760px}}
@media print{body{background:transparent;max-width:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style><body><header${lead.length > 22 ? ' class="long"' : ""}>${tag("h1",lead)}${tag("em",under)}${tag("p",m.Subtitle)}${cover}${tag("small",join([m.Volume,m.Date]))}</header>
<section>${tag("h2",m.Title)}${tag("p",names.join(" · "))}${tag("p",m.Interviewer && "Interviewed by "+m.Interviewer)}${tag("blockquote",m.Dedication)}${contents}</section>
${chapters}${m["Closing message"] ? "<aside>"+tag("p",m["Closing message"])+"</aside>" : ""}<footer>Set with Tell Me Again</footer></body></html>`;
}
