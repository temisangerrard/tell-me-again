// Fictional material only. Start a local server on 8787.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {join} = require("node:path");
const {tmpdir} = require("node:os");
const out = file => join(tmpdir(),file);
const answers = [
  "What did you keep? Um, I slept above the bakery. At four, the boards under my bed began to shake.",
  "My sister kept a yellow bicycle. She called it a taxi, though it had no seat at the back.",
  "Our kitchen had two clocks. One belonged to the landlord, the other to us.",
  "The band rehearsed on the jetty. I played a biscuit tin with two spoons.",
  "Downstairs in the bakery, I stood on a flour sack to reach the counter. My job was to count the rolls.",
  "That bicycle carried both of us. I sat on the iron bar with a folded towel between my knees.",
  "By our kitchen clock I was early for school. By his I had already missed assembly.",
  "I think I was nine when the band got its first booking. It might have been ten.",
  "I counted the rolls in pairs. A single roll at the end was mine, so I took my time over the arithmetic.",
  "One afternoon the bicycle lost a pedal halfway up Kite Hill. We pushed it to the top anyway.",
  "On Saturdays nobody looked at either kitchen clock. We ground egusi until the paste clung to the spoon.",
  "The band earned six bottles of ginger beer. Seven musicians, six bottles. You see the difficulty.",
  "Even now, if I pass a bakery, I count in twos.",
  "Coming down Kite Hill, no need to pedal. Na so we reach house.",
  "I have the smaller kitchen clock now. It runs seven minutes slow. I let it.",
  "I still have those band spoons. One has a dent the exact shape of my thumb.",
  "Okay, yes."
];
(async () => {
 const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
 try {
  const p = await browser.newPage({viewport:{width:390,height:844}});
  p.setDefaultTimeout(7000);
  const errors = [], calls = [];
  p.on("pageerror",e => errors.push(e.message));
  p.on("request",r => {if (r.method()==="POST") calls.push(r.url());});
  await p.goto("http://localhost:8787");
  await p.evaluate(async answers => {
    await loadClips();
    S.step=7; S.name="Pellwick"; S.me.name="Tillo"; S.elder.name="Mira"; reseat(); save();
    clips=answers.map((text,i)=>({id:"part"+i,q:i?"What came next?":"What did you keep?",who:"Mira",at:1000+i,dur:12,blob:new Blob(["synthetic"],{type:"audio/webm"}),text,tx:"ai"}));
    render();
  },answers);
  await p.getByRole("tab",{name:"Book",exact:true}).click();
  const book=await browser.newPage({viewport:{width:850,height:1000}});
  await book.setContent(await p.evaluate(()=>buildMagazine(bookItems().map(x=>x.id))));
  await book.screenshot({path:out("before.png")});
  await book.pdf({path:out("before.pdf"),printBackground:true,preferCSSPageSize:true});
  await p.getByText("Make a memoir",{exact:true}).click();
  assert.match(await p.locator(".sources strong").last().innerText(),/Insufficient/);
  assert.equal(await p.locator(".include").last().isChecked(),false);
  const plain=p.getByRole("button",{name:"Arrange without AI"});
  assert.ok(await plain.isDisabled());
  await p.getByRole("button",{name:/^Approve \d+ ready/}).click();
  for(const input of (await p.locator(".accept").all()).slice(0,-1)) await input.check();
  await plain.click();
  const chapters=p.locator(".chapters section");
  assert.equal(await chapters.count(),4);
  for(const [i,title] of ["Counting in Twos","The Yellow Taxi","Two Clocks","Seven Musicians"].entries())
    await chapters.nth(i).locator("input").first().fill(title);
  await p.locator(".fields input").first().fill("Counting in Twos");
  await p.locator(".fields input").nth(3).fill("Tillo");
  await p.locator(".fields input").nth(6).fill("For the next one up before four.");
  await p.locator(".chapters textarea").first().fill("I slept above the bakery. At four the boards under my bed began to shake.");
  await p.locator(".permission").check();
  await p.getByText("Preview book",{exact:true}).click();
  const html=await p.locator('iframe[title="Book preview"]').getAttribute("srcdoc");
  assert.ok(!html.includes("What did you keep") && !html.includes("Okay, yes."));
  for(const s of ["Na so we reach house","It might have been ten","egusi"]) assert.ok(html.includes(s));
  assert.equal(await p.evaluate(async()=> {
    await flushClipEdits();
    const b=parseBackup(await createBackup());
    return b.recordings[0].text===clips[0].text && b.recordings[0].edition.draft.includes("At four the boards") && b.recordings[16].edition?.include!==true;
  }),true);
  await book.setContent(html);
  assert.equal(await book.evaluate(()=>getComputedStyle(document.body).backgroundColor),"rgb(255, 250, 240)","Ivory paper");
  await book.screenshot({path:out("after.png")});
  await book.pdf({path:out("memoir.pdf"),printBackground:true,preferCSSPageSize:true});
  const pages=execFileSync("pdftotext",[out("memoir.pdf"),"-"]).toString().trim().split("\f");
  assert.ok(pages.length>=3 && pages.length<10 && pages.every(x=>x.trim().length>12));
  await book.setViewportSize({width:360,height:800});
  assert.ok(await book.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]); assert.deepEqual(calls,[]);
  const variants = await p.evaluate(async () => {
    const m = {Title:"A Lantern at Noon",Family:"Vellook"};
    const short = {c:{q:"What did you see?"},who:"Lumi",source:"I lit the lantern at noon.",prose:"I lit the lantern at noon."};
    const chapters = memoirChapters([short,{...short,who:"Odo",prose:"My lantern had a red handle."}]);
    const canvas = document.createElement("canvas");
    canvas.width = 100; canvas.height = 60;
    canvas.getContext("2d").fillRect(0,0,50,60);
    const photo = await new Promise(done=>canvas.toBlob(done));
    return [
      await memoirBook(memoirChapters([short]),m,false),
      await memoirBook(chapters,m,false),
      await memoirBook([{title:"The lantern",parts:[{...short,prose:Array.from({length:110},(_,i)=> "Entry "+i+". I lit the lantern at noon and carried it up to the attic.").join("\n")}]}],m,false),
      await memoirBook(memoirChapters([{...short,photo,cover:true,caption:"A study in light"}]),m,false),
      await memoirBook([{title:"Original Interview",parts:[short]}],m,true)
    ];
  });
  for (const [i,source] of variants.entries()) {
    await book.setContent(source);
    const path=out("variant-"+i+".pdf");
    await book.pdf({path,printBackground:true,preferCSSPageSize:true});
    const text=execFileSync("pdftotext",[path,"-"]).toString().trim();
    const pages=text.split("\f");
    assert.ok(pages.every(page=>page.trim().length>5));
    if (i===1) assert.match(text,/LUMI[\s\S]*ODO/i);
    if (i===2) assert.ok(pages.length>5 && text.includes("Entry 109"));
    if (i===3) assert.ok(text.includes("A study in light") && await book.locator("header img").count()===1);
    if (i===4) assert.match(text,/What did you see\?/);
    console.log(["Short","Two speakers","Long","Cover photo","Original interview"][i],pages.length,"pages");
  }
  await p.setViewportSize({width:1200,height:900});
  await p.evaluate(()=>{document.querySelectorAll(".sheetback").forEach(e=>e.remove());clips=[{id:"new",who:"Lumi",q:"What did you hear?",blob:new Blob(["test"],{type:"audio/webm"}),at:1,dur:8}];});
  await p.getByText("Make a memoir",{exact:true}).click();
  await p.getByText("Transcribe with AI").click();
  await p.getByText("Not now",{exact:true}).click();
  assert.ok(await p.getByRole("button",{name:"Write the memoir"}).isDisabled());
  assert.deepEqual(calls,[]);
  // The written memoir, with the writing model stood in for: consent given, names checked, chapters linked to answers.
  await p.setViewportSize({width:390,height:844});
  const sent=[];
  await p.route("**/api/story",r=>{sent.push(["names",r.request().postDataJSON()]);return r.fulfill({json:{names:[{heard:"Kite Hill",kind:"place",guess:"Kite Hill"}]}});});
  await p.route("**/api/memoir",r=>{sent.push(["memoir",r.request().postDataJSON()]);return r.fulfill({json:{title:"Counting in Twos",left:[],chapters:[{title:"The Flour Sack",quote:"",passages:[{from:[1,5],text:"I slept above the bakery. Downstairs, I stood on a flour sack to reach the counter."}]},{title:"The Yellow Taxi",quote:"",passages:[{from:[2,14],text:"My sister kept a yellow bicycle. Coming down Kite Hill, no need to pedal. Na so we reach house."}]}]}});});
  await p.evaluate(answers=>{document.querySelectorAll(".sheetback").forEach(e=>e.remove());["transcribe","write"].forEach(grantConsent);delete S.bookDetails;
    clips=answers.map((text,i)=>({id:"w"+i,q:"What came next?",who:"Mira",at:1000+i,dur:12,blob:new Blob(["synthetic"],{type:"audio/webm"}),text,tx:"ai"}));render();},answers);
  await p.getByText("Make a memoir",{exact:true}).click();
  await p.getByRole("button",{name:/^Approve \d+ ready/}).click();
  for(const input of (await p.locator(".accept").all()).slice(0,-1)) await input.check();
  await p.getByRole("button",{name:"Write the memoir"}).click();
  await p.getByRole("heading",{name:"Check the names"}).waitFor();
  await p.locator(".namecheck input").fill("Kites Hill");
  await p.getByRole("button",{name:"Write the memoir"}).click();
  await p.locator(".chapters section").first().waitFor();
  const body=sent.find(x=>x[0]==="memoir")[1];
  assert.equal(body.qa.length,16); assert.ok(body.qa.some(x=>x.a.includes("Kites Hill")) && !JSON.stringify(body).includes("Okay, yes."));
  assert.match(await p.locator(".chapters").innerText(),/Answers 1, 5/);
  await p.locator(".permission").check();
  await p.getByText("Preview book",{exact:true}).click();
  const written=await p.locator('iframe[title="Book preview"]').getAttribute("srcdoc");
  assert.ok(written.includes("<h1>The Pellwicks</h1>") && written.includes("The Flour Sack"));
  assert.deepEqual(errors,[]);
  console.log("17 sources, 4 chapters,",pages.length,"pages, backup and offline review passed");
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
