# Product rework: from recordings to a book you can see, 22 Dec 2026

The owner recorded about five minutes of their own stories and then had nothing to do with them. Each recording had to be turned into text one at a time, the magazine was hard to find, and nothing showed what the recordings were becoming. Someone else tested it with their family: the questions were good, but it still felt like a toy.

The fix is to make every recording turn into a finished story without being asked, and to show the book growing from the first one.

## What competitors do that works

- **Remento ($99/yr):** you talk, and "Speech-to-Story" turns the recording into a written story: a cleaned transcript, first person ("I remember") or third person, with a length slider. Every story is editable. The hardcover puts a QR code next to each story that plays the voice. Reviewers say the AI sometimes changes names or leaves out details.
- **Storyworth ($69–199):** one question a week by email, and the book builds up until you print it. A preview of the book is always available.
- **Tell Mel ($39–219):** AI phone interviews, rewritten into a life story. No printed book.

To take: an automatic written story, a book you can always see, voice codes in print. To do better: their own words with names checked, photos in the story, and a follow-up question drawn from what they just said.

## The new flow

1. **Talk** (or write, or add a photo). One consent, the first time, covers turning every recording into text from then on.
2. **The story is ready on its own.** After each recording: the words appear, then a short written story (a title, their words cleaned of "um" and repeats, in the first person). Nothing is invented: every sentence comes from the recording. Names come from the family list and are shown so they can be fixed in one tap.
3. **The next question comes from what they said.** "You mentioned Bray. What was the house like?" It is shown to whoever is asking. The app doesn't interview anyone itself.
4. **"Add a photo for this story"** on every story.
5. **The book is always visible.** A Book tab replaces Make: a cover with a family photo and the page count, the stories in order, and a page preview that grows with every story. Print, PDF and order the hardcover from there.
6. **Moving photos and the film** (paid) come out of the same book: photos come to life, and the film puts their voice over their photos.

## Transcription

| Model | Where | Cost | Notes |
|---|---|---|---|
| Whisper large-v3-turbo (today) | Cloudflare | about $0.0005/min | 4.5% word errors on our five test voices, 8 of 11 names right |
| Deepgram Nova-3 | Cloudflare, no new account | $0.0052/min | 6.0% on the same voices, 9 of 11 names; built and opt-in (`TX_MODEL=nova`) |
| ElevenLabs Scribe v3 | ElevenLabs, needs an account and key | $0.20/hour (about $0.0033/min) | best published accuracy (about 1.9% on Artificial Analysis); 90+ languages; tells speakers apart |
| Apple on-device speech | iPhone app (iOS 26) | free, nothing leaves the phone | for the native app |

The five test voices were synthetic (British, Indian, Irish, American, and an American voice reading a Nigerian story, with light background noise, saved as webm like the app records). Both cloud models scored almost the same, and both missed "Onitsha". Synthetic voices are too clean to tell the models apart. **The decision needs real recordings**: the owner's five minutes, or a backup from a tester family, run through all three models and compared word for word.

Separately, what users read is the written story, not the raw text, so a strong writing model matters as much as the speech model. Today's model for extracting family details (`llama-3.1-8b`) is too small to write stories. Candidates: a larger open model on Cloudflare (no new account), or Claude through the Anthropic API (needs a key).

## Making it feel less like a toy

- The book is the main screen: the cover, the page count, the latest story.
- Games move off the main tabs to "Play together" under Family.
- Season and streak counts give way to "12 stories, 34 pages".
- The cartoon cast stays on the landing page only.

## Order of work

1. Every recording becomes text automatically, with no per-recording buttons. "Turn all into text" catches up older recordings.
2. A written story for each recording (title and cleaned words), kept next to the exact transcript, both editable.
3. Book tab: cover, contents, live page preview, print and PDF, with the photos.
4. A follow-up question drawn from the last answer.
5. Pick the speech model from real recordings.
6. Moving photos and the film, once the video API key is in.

## Owner decisions

- An ElevenLabs account for Scribe v3 (new spend, about $0.20 per hour of audio).
- The writing model: open model on Cloudflare, or Claude (needs an Anthropic key).
- Real recordings for the transcription test: a backup file from the app.
- Stripe: sign in (`stripe login`) so the payment links can be created.
- Moving games off the main tabs.
