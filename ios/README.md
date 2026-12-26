# Tell Me Again for iPhone

A native SwiftUI app. It does what the web app's interview does: keep your own stories or someone else's, ask one question at a time from the shared question bank, record each answer on the phone, then write the whole interview up as one story in the storyteller's own words.

No third-party packages. iOS 17 or later.

## How it works

- **Questions** come from `questions.js` at the repo root, copied into `TellMeAgain/Resources/questions.json`. After editing the questions, run `node ios/tools/export-questions.mjs` from the repo root and commit the JSON.
- **Recording** (`Audio/`). Each answer is recorded as uncompressed CAF, so whatever reached the disk can still be read if the app is stopped mid-answer. The answer is written to `interview.json` before recording starts. When the take ends it is compressed to AAC (`.m4a`, about 0.5 MB a minute) and the CAF is deleted. On the next launch, `Store.recoverUnfinishedTakes()` repairs the header of any take that was cut off and keeps it. Background audio is on, so recording carries on with the screen locked.
- **On the phone only** (`Model/Store.swift`). Each interview has its own folder in Application Support (`interview.json` plus its recordings), and `family.json` holds your name, the people, the names list and consent. The server keeps nothing.
- **Stories** is home: the next unanswered question for a person, progress through their question bank, then the saved stories as covers. Games, characters, seasons, activity feeds and account screens are absent. **Tell your own** accepts words, a photo, or a recording in one sheet.
- **People.** Adding a storyteller accepts an optional birth year and childhood place. The same details can be edited from the single people list in Family. After writing consent, these details go to the existing writer as family background; they are never substituted for words the person actually said.
- **Book** paginates saved story text and photos. Preview and PDF use the same rendered pages, with a real page count and contents list. An empty Book opens the first step, not a disabled magazine form. The editable book title is first requested here.
- **Family** holds people, the editable family spelling list, reading size, privacy, backup and restore. The backup is a local JSON file containing family details, stories, photos and audio; the reminder stays until a backup has been saved newer than the latest story edit. Restoring validates the complete file before replacing the library and withdraws network consent.
- **Write-up** (`Store.writeUp`, same steps as `js/interview-story.js`):
  1. Every answer goes to `POST https://tellagain.app/api/transcribe` as `audio/mp4`. The family's names go in the `x-names` header, URL-encoded and at most 170 characters, never in the URL.
  2. `POST /api/story` with `task: "names"` lists the words to check. You correct them on the "Check the names" screen. The corrections go into the answers and to the front of the family's names list.
  3. `POST /api/story` writes the story: title, text and quote. All three can be edited.
- **Consent** (`Model/Consent.swift`, `Views/ConsentViews.swift`), as in `js/privacy.js`. The app asks at the first tap of Record in each interview ("Allow this recording?", 16 or older), then the phone asks for the microphone and asks again before any audio or text leaves the phone ("Write up the stories?"). You can withdraw consent under Family.
- **Writing jobs.** The Store owns jobs and pending name checks, so moving between tabs does not lose them. Leaving the app itself may suspend work; interrupted interviews keep saved transcripts for retry. Deletion cancels pending jobs and every network step rechecks consent and existence before saving. Source audio is offered for a quote only if it matches one original answer verbatim.
- **Design.** The web app's tokens (white by default, night when the phone is dark, accent `#E26B3F`), Bricolage Grotesque for headings and Fraunces for the story, both from `fonts/`. Every font scales with Dynamic Type, and controls have VoiceOver labels.

## Build and run

Open `ios/TellMeAgain.xcodeproj` in Xcode, pick an iPhone simulator, and press Run. You don't need a signing team to run it in the Simulator.

Xcode 26 needs its matching iOS Simulator platform (Xcode > Settings > Components, or `xcodebuild -downloadPlatform iOS`). Without it, Xcode lists no simulators and won't build the app icon. As a fallback, this builds and runs on an older simulator runtime, leaving out only the app icon:

```bash
xcodebuild -project ios/TellMeAgain.xcodeproj -target TellMeAgain -sdk iphonesimulator -arch arm64 \
  EXCLUDED_SOURCE_FILE_NAMES=Assets.xcassets ASSETCATALOG_COMPILER_APPICON_NAME= ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME= build
xcrun simctl install booted ios/build/Debug-iphonesimulator/TellMeAgain.app && xcrun simctl launch booted app.tellagain.ios
```

### Running an interview with no microphone

In debug builds only, `TMA_SAMPLE_AUDIO` can name a folder of 24 kHz mono 16-bit `.caf` files. Each take then uses the next unused file instead of the microphone. Everything after the take is the real path: compressing, transcribing, the names check and the story. To make one from any recording:

```bash
afconvert -f caff -d LEI16@24000 -c 1 answer.m4a samples/01.caf
SIMCTL_CHILD_TMA_SAMPLE_AUDIO=$PWD/samples xcrun simctl launch booted app.tellagain.ios
```

## Tests

The model, API client and audio-file tests run on the Mac, with no simulator:

```bash
cd ios && swift test
```

The same files make up the `TellMeAgainTests` target, which runs in Xcode (Product > Test) or with:

```bash
xcodebuild test -project ios/TellMeAgain.xcodeproj -scheme TellMeAgain -destination 'platform=iOS Simulator,name=iPhone 16 Pro'
```

 The API tests use a stub network, so they never call the live server.

## Before the App Store

- Apple Developer account ($99/year), then set the signing team and check the bundle id `app.tellagain.ios`.
- The privacy notice (`PrivacyView`) and Apple's privacy "nutrition label": audio and text are sent to Cloudflare for processing and not kept, and there is no tracking.
- The live API needs no changes for the app. URLSession sends no `Origin` header, so the worker's same-origin check lets it through. Rate limits are per IP address, the same as for the web app.

## Screen-review verification

`ScreenSnapshotTests` renders production SwiftUI views in real Simulator windows and attaches screenshots to the Xcode result bundle. It covers empty and populated Stories/Book, setup, person details, PDF pages, Family, story editing, the unified composer, both consent views, a pending names check, writing progress, rewrite confirmation and large dark text. Fixtures are fictional, in a separate test library. The network/model tests separately exercise the full write-up pipeline.

The Simulator's UI automation service stalled establishing a session on this Mac, so this update does not claim a successful automated tap walkthrough. Native host tests and rendered snapshots use the functioning Xcode test runner.
```bash
xcodebuild test -project ios/TellMeAgain.xcodeproj -scheme TellMeAgain \
  -destination 'platform=iOS Simulator,name=iPhone 16 Pro' -parallel-testing-enabled NO
```

The model regressions include preservation of every book character, PDF word counts, backup/restore with audio, unsafe backup rejection, old-file compatibility, across-interview question progress, source-quote matching, consent withdrawal during transcription and deletion during a pending response.

## Release candidate and App Store

See [App Store release checklist](docs/app-store-release.md). Native CI executes the model/API tests, an unsigned Release build and the simulator snapshot tests. Family backups can be protected with a passphrase using AES-256-GCM and PBKDF2-SHA256 (600,000 rounds). iPhone backup files retain the existing native archive schema; web backup migration is a separate outstanding task. Save the original web backup before changing devices. Private files are excluded from automatic iOS device backup; the user chooses their own backup destination. No Apple team, profile or signing credential is stored here.
