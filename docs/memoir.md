# Book review and print

Choose **Book → Make a memoir**. The edition selector also offers Original Interview. The magazine keeps its own preview button.

**1. Review the answers.** Each recording keeps its audio, original transcript when available, current transcript and editable publication copy. Answers that say nothing ("Okay, yes.") start left out, still on screen. One button approves every answer with no flag; flagged ones are approved one at a time. An approval belongs to those exact words and that exact flag, is saved with the recording, and lapses if either changes.

**Follow-ups.** During an interview, **Suggest a follow-up** turns the answer so far into text and asks `/api/followup` (`src/followup.js`) for up to three questions about things the storyteller just said. Recording carries on and the answer stays in one piece. The asker reads them and decides; the model never speaks to the storyteller. Nothing is sent without that tap and the writing consent, so Record only never shows the button. The server drops a suggestion that points at words they didn't say, adds a name or number of its own, or could be answered yes or no. The same suggestions are on each answer in the review.

**2. Write the memoir.** With the existing writing consent, the approved answers go together to `/api/memoir` (`src/memoir.js`), one storyteller at a time. First the names check lists words that may have been misheard. The model then returns chapters made of passages, each naming the answers it came from. The server drops any passage that points at no answer and lists answers that weren't used. **Arrange without AI** groups answers by shared words on the device and sends nothing.

**3. Review the book.** Each passage shows its answers and their audio. Names, numbers and longer words that none of its answers contain are listed as "Not in the recording". It is a pointer, not proof: it can miss a wrong claim made from their own words. Leaving out an answer blocks the book until its passages are removed. Any change to a chapter asks for the final confirmation again.

The draft lives in `S.memoir` on the device and travels in backups. A failed rewrite changes nothing, and a rewrite asks before replacing edits. Deleting a recording deletes the passages written from it.

Very long interviews are sent in groups of 30 answers, so related answers in different groups won't share a chapter.

## Fictional example

The first source begins “What did you keep? Um, I slept above the bakery. At four, the boards under my bed began to shake.”

The edited opening reads “I slept above the bakery. At four the boards under my bed began to shake.”

This example uses the arrangement without AI. In *Counting in Twos*, the opening leads into the flour sack at the counter, the arithmetic of an odd roll and the adult habit of counting in pairs. These passages come from sources 1, 5, 9 and 13. Chapter titles in the sample are human edits.

## Reproduce

Run npm test. With a local server on port 8787, Playwright Chromium and Poppler installed, run node test/memoir.browser.cjs. The test writes fictional screenshots, comparison PDFs and the sample memoir to the temporary directory. Use the browser print dialog at A5, with browser headers and footers off. Contents links target chapters. Page numbering depends on browser support for CSS margin boxes. Check physical iOS print preview, long headings, photo rotation and binding margins before production printing.

## Samples

All fictional. `samples/memoir-sample.pdf` was written by the live model from nine answers, with no hand edits. `samples/before.png` shows the old magazine and `samples/after.png` the memoir, from different fictional interviews.
