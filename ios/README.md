# Tell Me Again for iPhone

A native SwiftUI app. It does what the web app's interview does: keep your own stories or someone else's, ask one question at a time from the shared question bank, record each answer on the phone, then write the whole interview up as one story in the storyteller's own words.

No third-party packages. iOS 17 or later.

## How it works

- **Questions** come from `questions.js` at the repo root, copied into `TellMeAgain/Resources/questions.json`. After editing the questions, run `node ios/tools/export-questions.mjs` from the repo root and commit the JSON.
- **Recording** (`Audio/`). Each answer is recorded as uncompressed CAF, so whatever reached the disk can still be read if the app is stopped mid-answer. The answer is written to `interview.json` before recording starts. When the take ends it is compressed to AAC (`.m4a`, about 0.5 MB a minute) and the CAF is deleted. On the next launch, `Store.recoverUnfinishedTakes()` repairs the header of any take that was cut off and keeps it. Background audio is on, so recording carries on with the screen locked.
- **On the phone only** (`Model/Store.swift`). Each interview has its own folder in Application Support (`interview.json` plus its recordings), and `family.json` holds your name, the people, the names list and consent. The server keeps nothing.
- **Starting.** Home asks "Whose stories are we keeping?": **Mine** (your first name, then the first question) or **Someone else's** (their name, how they're related, a character, and your name the first time). The first question is on screen in a tap or two; nothing is asked before it that the interview doesn't need.
- **The cast** (`Design/Cast.swift`): the web app's clay characters from `art/characters`, animated, or still when the phone asks for less motion. Each person gets one, and each chapter of questions has one of the web app's colour blocks (honey, coral, sky).
- **Write-up** (`Store.writeUp`, same steps as `js/interview-story.js`):
  1. Every answer goes to `POST https://tellagain.app/api/transcribe` as `audio/mp4`. The family's names go in the `x-names` header, URL-encoded and at most 170 characters, never in the URL.
  2. `POST /api/story` with `task: "names"` lists the words to check. You correct them on the "Check the names" screen. The corrections go into the answers and to the front of the family's names list.
  3. `POST /api/story` writes the story: title, text and quote. All three can be edited.
- **Consent** (`Model/Consent.swift`, `Views/ConsentViews.swift`), as in `js/privacy.js`. The app asks at the first tap of Record in each interview ("Allow this recording?", 16 or older), then the phone asks for the microphone and asks again before any audio or text leaves the phone ("Write up the stories?"). You can withdraw consent under Family.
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
