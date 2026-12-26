# Tell Me Again — App Store preparation

Target: `app.tellagain.ios`, version 1.0 (raise build number for each upload); iOS 17+.
No signing team or Apple credentials are committed. The native app uses the existing worker
for verified email sign-in, account deletion and optional Cloudflare transcription / write-up. A verified unexpired session is required for new recordings and written stories. The saved library, playback, book and backup remain accessible offline and after sign-out. No family data is attached to account requests.

## Listing draft (only publish after Release + physical-device testing)

- Name: Tell Me Again (check availability in App Store Connect)
- Subtitle: Record your family stories
- Category: Lifestyle; secondary Productivity
- Keywords: family,memories,interview,stories,recording,memoir,book,oral history
- Description:

Record the stories your family remembers. Sit with someone you love, choose a question and record their answer. Tell your own story in words or with a photo.

Keep recordings on your iPhone. When you choose to write up an interview, Tell Me Again transcribes the answers, lets you check names and turns them into a story you can edit.

Choose the stories for a family book and export it as a PDF. Save a protected backup before changing phones.

- Support URL: https://tellagain.app/ios-support
- Privacy Policy URL: https://tellagain.app/ios-privacy
- Marketing URL: https://tellagain.app/
- Pricing: free; no subscriptions or purchases; verified email sign-in before new sessions
- Screenshot plan: real Release captures of Stories, an interview, saved story with playback,
  Book preview, Family backup. Use fictional family/audio throughout. Never publish a real user's
  personal records. Capture required iPhone and iPad sizes if retaining both device families.

## Privacy questionnaire (verify with owner and processing terms before submission)

The app has no advertising, tracking, native usage analytics, third-party SDK or HealthKit. Existing email account records and account identifiers are processed for sign-in and aggregate verified-account counts. Declare Email Address and User ID as linked to identity, not tracking; verify actual retained data before App Store submission.
Family content and the optional photo stay in the sandbox; backup excludes the application-support
library from automatic device/cloud backup; a person chooses where to export their own file.
Audio data and names are sent only after the explicit write-up consent; text, relationship and
optional family details are sent for names/story processing. Cloudflare’s current [Workers AI data usage policy](https://developers.cloudflare.com/workers-ai/platform/data-usage/) states standard inference does not retain content beyond providing the response, subject to limited exceptions; confirm actual configuration and terms before selecting Apple's data collection answers.
If the provider retains any accessible audio, name or content beyond servicing the request in
real time, disclose the corresponding Audio Data, User Content, and name/contact/related categories
as collected, not used for tracking, under App Functionality. Do not select “Data Not Collected”
solely from a code audit: Apple's definition depends on the processor's actual retention.
The app manifest declares no tracking, technical diagnostics (request rate-limiting and operational security), local UserDefaults and file-metadata reasons. The diagnostic records have no account association in the native client. Confirm actual Cloudflare metadata, linking and retention in the privacy questionnaire.

Age rating: complete Apple's actual questionnaire (no default answer inferred).
Recording consent requires persons 16+ or a parent/guardian agreement and presence; check
the applicable child-safety rules before setting any public age claim. No public feed or chat.

Official guidance:
- https://developer.apple.com/app-store/review/guidelines/
- https://developer.apple.com/app-store/app-privacy-details/
- https://developer.apple.com/documentation/bundleresources/privacy-manifest-files
- https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds
- https://developer.apple.com/testflight/

## Reviewer notes (draft)

Sign in using a reviewer-accessible email and its emailed verification code. Provide Apple with a verified, secure reviewer path before public review; mandatory sign-in for local-only functionality requires App Review justification and an actual account-based benefit. Open Stories and start a story. Choose a storyteller and a question.
Grant the recording permission and microphone permission, record a short fictional answer
and stop. Play it back. Writing is optional and prompts for network consent before sending
audio and names to the existing service. Alternatively, save a written story and photo.
Open Book to preview and export a PDF. Family allows local backup, restore, consent withdrawal
and deletion. Account verification and session checks use the network; the optional write-up request is separately consented. Local family material does not accompany account requests. Background audio is for continuing
the interview when the phone is locked, not playback of background content or tracking.

## Hard gates

1. Apple membership must be activated; holder selects valid team and provisions this ID.
   Complete any legal agreements in App Store Connect as the account holder.
2. Exact-head native tests and unsigned Release build pass with bundled icon and privacy manifest.
   Run signed Release on a physical iPhone: fresh launch in airplane mode (new-session gate, backup recovery); live email OTP and sign-out/account deletion; offline after verification; microphone permission
   decline/accept, interruptions, 20+ minute recording, phone locked, force-close recovery,
   offline persistence; photo permission/selection, Dynamic Type, dark mode, long PDF export and
   sharing, protected backup and wrong passphrase, restore atomicity, deletion.
3. Verify actual live API consented write-up with fictional non-sensitive data after owner approval.
   Verify processor claims and public support/privacy URLs; review Apple's export-compliance
   questionnaire for CommonCrypto/CryptoKit use of standard encryption.
4. Native JSON backup format is not currently interchangeable with the web JSON archive.
   Preserve both originals; do not tell users to erase browser storage after installing iOS.
   A separate lossless importer (all audio formats, original transcripts, photos and editorial
   metadata, plain and protected web files) needs implementation and migration regression tests.
5. Set actual metadata, verified screenshots, accessibility and age questionnaire; complete App
   Store Connect validation, upload a signed archive, TestFlight internal beta, then App Review.
   No external TestFlight or App Store release until real-device QA and owner sign-off.

The first-party web app stays deployed separately; the optional web account/consented metrics
feature does not grant the native client native usage measurement or AI consent.
