# iOS screen review implementation

Applies the 23 December screen review to the native iOS app on PR #41.

| Recommendation | Native implementation |
| --- | --- |
| Stories, Book, Family | Three persistent tabs; Stories opens first. |
| Stories first, next-up above covers | Next unanswered question with person and real question progress, then saved stories. Across-interview progress excludes questions already answered. |
| Cut games, clay cast, seasons and activity | Removed character picker, renderer and bundled clay images. No game, season, activity or account screens in iOS. Raw answers stay inside each story. |
| Collect context during onboarding | Optional birth year and childhood place when adding a storyteller; editable in Family. After explicit user approval in this task, included in writing requests only after in-app consent. |
| Single Tell your own sheet | Words, a photo, or both; recording starts here too. Photos stay local, with a resized JPEG copy stripped of metadata. |
| Keep question and recording | One question, follow-ups and large recording targets. Finish appears after the first saved answer. |
| Short consent | Two sentences plus the full privacy notice. Updated notice version requires consent again for the newly included storyteller context. |
| Only doubtful names; dismiss a row | Uses the server's curated names, omits known spellings and explicitly confident unchanged items. Keep this spelling dismisses one row without changing the transcript. |
| Story copy and rewrite protection | Editable title, quote and body; no redundant helper captions. Rewrite always confirms before replacing a story. |
| Real Book | Pages come only from saved stories and photos. Preview and export use the same PDF. Real page count, storyteller names and contents; editable title first appears in Book. Empty Book leads back to Stories. |
| Family cleanup | One editable people list, family spellings, backup/restore, reading size and privacy. Uses phone appearance. |
| Backup reminder | Persists until a backup is successfully saved, and returns after a newer story/edit. Includes audio and photos. Restore validates before replacing data and withdraws network consent. |
| Leave while writing | Library-owned jobs and pending names checks survive navigation between tabs. A draft shows progress or needs attention. App suspension may pause work; saved transcripts support retry. |
| Source audio | Hear original answer appears only for a quote matching exactly one transcript. No guessed sentence-to-audio alignment. |
| Poor audio | Empty speech or insufficient story content produces an actionable error rather than generated filler. |

The landing-page rebuild and game-code archival are web changes, outside this iOS update. The repository already records the games at the family-sitting-games tag. Printed books, paid films and cloud accounts remain future features; the app has no purchase controls for them.

## Verification

Model/API tests use a per-test network stub. Native host snapshot tests use a separate library (random UUID), fictional stories and test audio. Screenshots show production SwiftUI views rendered in a Simulator window. The fixtures live only in the test target. The UI-automation service stalled while establishing its session, so a successful tap-driven walkthrough is not claimed.

Physical-microphone behavior and device signing are not part of this Simulator review. No production deployment occurs in this PR.

Final checks: 45 Swift package tests passed on macOS; 46 Swift Testing tests plus one native XCTest screen-capture case passed on the iOS 18.2 iPhone SE Simulator (47 tests total). All 155 web tests passed after rebasing onto main. The native test produced 18 images: 17 SwiftUI window captures and one page rendered from the exact exported PDF. The Simulator run excluded the unchanged app-icon asset catalog after Apple's asset tool stalled; application code and views were compiled normally. A subsequent ordinary Xcode build, including the icon catalog and updated shared questions, succeeded.
