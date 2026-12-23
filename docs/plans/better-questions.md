# Better questions

Written 2026-12-23. Why the bank in `questions.js` was rebuilt, what it is built on, and the rules it now follows.

## The problem

The owner's words: the questions "don't really bring out things". People want the history others would want to know: how you got your first job and your second, how you made your money, how you came to move to Ibadan (or wherever), when and how you met someone, the places you have been, the big decisions. "If you don't ask me good enough questions, you'll never get to that stage."

The old bank (101 questions) was good on the house, the kitchen and the senses, and thin on adult life: one question about the first job, none about the second, none about how money was made, lost or saved, nothing about the decisions that set a life's direction. Many follow-ups were yes/no ("Did you like it?", "Is it still there?"), which close a story instead of opening it. And the Work and Leaving chapters were off by default for new families, so most people were never asked about either.

## What the research says

**Oral-history practice.** The Oral History Association asks interviewers to prepare a guide of themes and open questions, to listen actively, and to follow up for "clarification, elaboration, and reflection" ([OHA Principles and Best Practices](https://www.oralhistory.org/best-practices); [2025 PDF](https://oralhistory.org/wp-content/uploads/2025/12/2025-OHA-PrinciplesBP_Best-Practices.pdf)). Guides built on that practice say to start with routine, safe questions and keep sensitive ones for later ([National Park Service](https://www.nps.gov/articles/000/oral-history-resources-interviewing.htm)), and to open with "tell me about" or "describe" instead of questions with a one-word answer ([Smithsonian Institution Archives](https://siarchives.si.edu/history/how-do-oral-history)).

**StoryCorps.** Its Great Questions lists are arranged by theme (growing up, school, work, love, family, war, illness) and close with what the person wants future generations to know. It asks interviewers to pick a few topics and five to ten questions, and to ask the storyteller beforehand which stories they want to tell ([StoryCorps tips and Great Questions list, PDF](https://s3.amazonaws.com/diy.storycorps.org-assets/uploads/2020/05/SC.TipsforEffectiveInterviews.GreatQuestionList.pdf); [StoryCorps help: what questions should I ask](https://support.storycorps.org/help-center/what-questions-should-i-ask-in-my-interview)).

**Life review and reminiscence.** Robert Butler described the life review as a universal, purposeful return to one's past in later life ("The Life Review: An Interpretation of Reminiscence in the Aged", *Psychiatry* 26, 1963; [summary](https://encyclopedia.com/education/encyclopedias-almanacs-transcripts-and-maps/life-review)). Barbara Haight's structured life review made it a guided interview that walks the life in order: childhood, adolescence, family and home, adulthood, then a summing up ([Life Review and Experiencing Form, UWO summary](https://instruct.uwo.ca/kinesiology/9641/Assessments/Psychological/Life_Review.html); Haight and Haight, *The Handbook of Structured Life Review*, 2007). Order matters: going through a life in sequence lets each era prompt the next.

**The Legacy Project.** Karl Pillemer's Cornell project interviewed over a thousand older Americans, starting from one open question about the lessons of a life and then going area by area: work, marriage, children, health, faith, regrets ([Cornell Chronicle](https://news.cornell.edu/node/270671); [Ask your elders: six great questions](https://legacyproject.human.cornell.edu/?p=2677)). The lesson for us: advice lands best attached to the story it was learned from, so the advice questions ask when and how it was learned.

**Turning points and key scenes.** Dan McAdams's Life Story Interview asks for specific scenes: a high point, a low point, a turning point, an early memory, a vivid adult memory, a wisdom event, and the next chapter. Each is asked as a single episode: what happened, when, where, who was there, what you thought and felt ([Life Story Interview instructions](https://web.lemoyne.edu/~hevern/psy444_24F/documents/Life%20Story%20Interview%20Instructions.pdf); [Northwestern Magazine](https://www.northwestern.edu/magazine/winter2005/feature/redemption/sidebar1.html)). This is the best model we found for questions that produce a story instead of an opinion.

**When memory is richest.** People recall far more from roughly age 10 to 30 than from any other stretch of life, the "reminiscence bump" (Rubin and colleagues, 1986 onward; [systematic review](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6289446/)). Those are the years of school, first jobs, first pay, leaving home and meeting a partner, so the bank puts its weight there.

**Storyworth and Remento.** Storyworth sends one question a week from a library of hundreds, which the user can edit or replace ([Storyworth questions](https://welcome.storyworth.com/questions); [Storyworth help](https://help.storyworth.com/en_US/when-are-the-question-prompts-sent-are-there-examples)). Remento mixes library prompts, prompts personalised from a short questionnaire, photo prompts and custom questions, and says the custom ones get the most intimate answers ([Remento: picking prompts](https://resources.remento.co/getting-started/picking-prompts); [Remento help](https://help.remento.co/en/articles/8365920-how-to-add-and-manage-prompts)). Both are written for someone answering alone, in writing or to a phone; neither gives the person asking anything to say next. That is where this app can do better: a person in the room who can read the next follow-up.

## What makes a question produce a story

From the sources above, and from reading the old bank against them:

1. **One episode, with a time and place.** "How did you get your first job?" beats "Tell us about work". "The day you arrived" beats "what was it like moving".
2. **Firsts and changes.** The first job, the first pay, the first night somewhere new, the day something ended. A first has a beginning, a middle and an end built in.
3. **A decision.** "How did you decide to...?" makes someone tell the options, who they asked, and what it cost. Decisions are where a life turns.
4. **Money.** How much it was, what it bought, who it went to. Numbers anchor a memory and tell the next generation what life cost. People talk about money when asked plainly and kindly.
5. **A move.** Who went first, how they travelled, where they slept, who they knew there.
6. **A person.** Who helped, who said no, who was in the room. A named person carries a story.
7. **What happened next.** The one follow-up that always works.

## Follow-ups for someone who isn't an interviewer

Most askers freeze after the first answer. So every question carries its own follow-ups, written for it, in roughly the order an interviewer would use them:

- **Pin it down:** when was this, how old were you, where were you.
- **Who:** who was there, who helped, who was against it.
- **How much, what exactly:** what did it pay, what did it cost, what did you carry.
- **What happened next.**
- **How it felt,** then or now.

They are open questions, never yes/no, so reading the next one aloud always moves the story on. The `tip` is one line of coaching for the asker: mostly, stay quiet, let the pause work, and ask for names.

## The bank now

A life spine, in the order a life is lived. New chapters: **Money**, **Places & travel**, **Big decisions**, **Hard times**. Existing chapter ids are kept, so saved families and backups still load.

| chapter | what it covers |
|---|---|
| names | names, birth, where the family comes from |
| home | the house, the street, the people in it |
| fun | school and growing up: teachers, friends, the teenage years, leaving school |
| food | the table, recipes, food that was short |
| work | first job, second job, how each job came, bosses, the business, the job that changed things |
| money | first pay, how money was made, saved, lost, lent and spent |
| journey | moving: leaving home, arriving, the first night, settling |
| travel | places been, first trips, journeys that went wrong |
| love | meeting, courting, the families, the wedding, the marriage |
| parent | becoming and being a parent |
| turns | the big decisions and turning points, the road not taken |
| faith | belief and the celebrations of the year |
| hard | illness, loss, the hardest year, getting through |
| nation | history as it happened to them |
| us | between siblings, partners, friends |
| things | photographs, objects, cloth, handwriting |
| wisdom | pride, lessons, what to pass on |

Every chapter on the spine has deeper questions (depth 3 or 4) that open its turning points ("How did that job come to an end?", "What made you decide to go?"). Depth still runs 1 warm-up, 2 people and place, 3 change and hard things, 4 legacy; sittings ease in.

Questions are written to work read aloud by the asker or read by someone telling their own life: "you" for the storyteller, "us" for the family, and "me" only in questions written for a sibling, partner, friend or child.

All chapters are on by default for new families. Families made earlier get the new chapters, plus Work and Leaving, added once.

### Rules the tests enforce

`test/questions.test.mjs`: unique ids; a real chapter; depth 1 to 4; at least three follow-ups, all questions, none repeated; no question or follow-up opens with a yes/no word (is, are, was, did, do, have, can, would...); sensitive questions have a tip that offers a way out; every spine chapter has a question at depth 3 or 4; at least 200 questions; questions for anyone never say "me"; plus the old rules (no em dashes, no "not this, it's that", no banned words, coverage for every relationship and depth). `test/christmas.test.mjs` still checks that the Christmas page lists only bank questions.

### Ids

Questions are matched to recordings by their text. Every question kept from the old bank, reworded or not, carries its old id explicitly. A reworded question may be asked again of someone who answered the old wording; that is accepted. Ids of cut questions are retired and never reused.
