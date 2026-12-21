# Christmas launch: first paying families before 31 December

Owner decisions are marked **[owner]**. Everything else can be done in the repo.

## Where the product stands (21 Dec)

- Live and free at tellagain.app: questions, recording, transcription, family dashboard, magazine export, games.
- Sign-in endpoints are stubs, there is no cloud storage and there is no payment flow.
- Recordings live on the device. The Make tab already turns reviewed transcripts into a magazine (HTML, print to PDF).

## The offer: sell the keepsake, not the software

People pay at Christmas for a gift and a result. The fastest honest path is to sell the finished keepsake and fulfil the first orders by hand, then automate what sells.

| Offer | What the buyer gets | Build needed | Fit for 10 days |
|---|---|---|---|
| **Family Book (PDF)** | A designed book from their stories, photos added, delivered as a PDF | Hand-finish the existing magazine export for the first orders | Best |
| **Printed Family Book** | The same book, printed and posted | Print partner, shipping cut-off | Possible; check last Christmas delivery dates |
| **Gift card** | "Give a parent's stories a home": a code the recipient redeems for a Family Book | A simple code page or manual codes | Good, gifts sell in this week |
| **Family plan** | Encrypted cloud backup, shared library, longer exports, billed yearly | Accounts, R2 storage, billing | Sell as a founding-family pre-order, build in January |
| **AI film** | A short film from their photos and recorded stories | Model/vendor, consent flow, review step | Waitlist and pre-order add-on; build after Christmas |

## AI video: where it fits

Animating old photographs and turning a person's own recorded stories into a short film is a growing niche with older relatives and their families. Rules for doing it well:

- The film uses the person's own recorded voice and real photographs. No synthetic voice or invented speech for someone who has not agreed.
- Every film is reviewed by the person asking before it is made, and by the person featured whenever they are alive.
- Marked as AI-assisted where animation is used.
- Consent step before any photo or audio leaves the device, with the same `grantConsent` pattern the app already uses. Bump `PRIVACY_V` when the notice changes.

## Ten-day plan

| Day | Work |
|---|---|
| 21 Dec | Ship `/christmas` (20 questions page). **[owner]** pick price and offer. |
| 22 Dec | **[owner]** Stripe Payment Links for Family Book (PDF) and gift card. Add a Buy section to the landing page. |
| 23 Dec | Gift flow: buyer email, recipient name, delivery message. Order form that creates a manual fulfilment list. |
| 24 Dec | Share cards for WhatsApp and Instagram stories. Post the questions page to Substack and X. |
| 25 to 27 Dec | Family gatherings: ask ten people to record one story each, collect feedback, offer the Family Book to each. |
| 28 to 30 Dec | Fulfil orders by hand, record what took time, fix the export layout. |
| 31 Dec | Count orders, write the post about what happened, set January build list (accounts, cloud backup, film). |

## Distribution this week

- `/christmas` on tellagain.app, shared from Substack and the personal site.
- Direct outreach to 30 people with parents or grandparents, using `docs/tester-invite.md`.
- WhatsApp is where families already talk: one pre-written message per relationship (parent, grandparent, sibling).
- Ask every tester to send one story back; a real story from a real family is the best proof.

## Owner decisions

1. **[owner]** Price for the Family Book (PDF) and gift card.
2. **[owner]** Payment provider account (Stripe Payment Links is the quickest; Paddle if VAT handling matters more).
3. **[owner]** Legal status of Settley Studio and a refund policy for digital goods.
4. **[owner]** Whether to name the product "Family History" in search copy (the page title and `/christmas` already use the phrase) or keep Tell Me Again alone.
5. **[owner]** AI film: waitlist only this year, or a pre-order add-on.
6. **[owner]** Print partner and last order date, if printed books are offered.

## Measure without tracking

No analytics tools. Count orders, replies, recordings people send back and Payment Link sales from the payment dashboard.
