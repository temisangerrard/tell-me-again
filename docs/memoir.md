# Book review and print

Choose **Book → Make a memoir**. The edition selector also offers Original Interview. The existing magazine templates have their own preview button.

Each recording keeps its audio, original transcript when available, current transcript and editable publication copy. Older copies cannot recover text already overwritten before this change. Each passage belongs to its recording ID. A chapter contains ordered references to those passages. Draft, source basis, heading, revision counter and selection travel with the clip in the existing backup. The local guide and cover fields travel with family settings. Permissions and approvals must be confirmed for each export. Deleting a recording deletes its edition data too.

Composition works offline. Shared vocabulary or an explicit group heading connects nonadjacent answers by speaker. The engine removes leading prompts and some repeated speech. It adds no bridging events or dialogue. Vocabulary matching can miss paraphrases or join unrelated memories. Use the group field to correct associations and the passage editor to shape transitions. The local spelling guide flags nearby spellings without sending terms or replacing the recording. Family transcription hints still follow the existing consent flow.

## Fictional example

The first source begins “What did you keep? Um, I slept above the bakery. At four, the boards under my bed began to shake.”

The edited opening reads “I slept above the bakery. At four the boards under my bed began to shake.”

In *Counting in Twos*, the opening leads into the flour sack at the counter, the arithmetic of an odd roll and the adult habit of counting in pairs. These passages come from sources 1, 5, 9 and 13. Chapter titles in the sample are human edits.

## Reproduce

Run npm test. With a local server on port 8787, Playwright Chromium and Poppler installed, run node test/memoir.browser.cjs. The test writes fictional screenshots, comparison PDFs and the sample memoir to the temporary directory. Use the browser print dialog at A5, with browser headers and footers off. Contents links target chapters. Page numbering depends on browser support for CSS margin boxes. Check physical iOS print preview, long headings, photo rotation and binding margins before production printing.
