# Flashwise — Build Blueprint

Copyright (C) 2026 Jhamal Symister. GNU General Public License v2.0 (see LICENSE.txt).

> Flashwise is a playful iOS app for students cramming for exams — built to learn in short sessions and track progress.

Drawing BP-AI-001 Rev. A · Scale NTS

Drawn by Jhamal Symister · Ajax
Email: jhamalsymister@gmail.com
Phone: 365-885-9347

## A. Overview [CONCEPT]

**The idea:** Flashcards that quiz you with spaced repetition: build decks per course, study in five-minute sessions, and ask an AI chat assistant to explain anything you keep getting wrong.

- **Audience:** Students cramming for exams
- **Platform:** IOS app
- **Monetization:** Subscription
- **Visual style:** Playful
- **Complexity:** Moderate · estimated total build ≈ 27 focused days (rough guide, not a quote)

## B. Screen map [REAL]

### iOS screens

**Tab bar:** Home · Learn · Settings

- **Learn** (tab) — Core screen — design it phone-first, then widen.
- **Course detail** (stack) — Everything about one item, with the main action always visible.
- **Lesson** (stack) — Core screen — design it phone-first, then widen.
- **Progress** (stack) — Core screen — design it phone-first, then widen.
- **AI assistant** (stack) — Chat with the AI, clearly labelled as AI.
- **Offline / sync status** (stack) — Honest sync state: saved here, syncing, or synced.
- **Analytics (web only)** (stack) — The few numbers that prove it's working — nothing vanity.
- **Notifications** (stack) — Everything that pinged, in one calm list.
- **Settings** (tab) — Account details, preferences, sign out, delete account.

## C. Feature list [REAL]

### Must-have (MVP)
- Course catalogue by level
- Lesson pages that work on a phone
- Progress saved per lesson

### Should-have
- Quizzes with instant feedback
- Study streaks and reminders
- Push notifications with an in-app notification centre and opt-out settings
- Subscription paywall with a free trial and honest cancel path

### Later
- Certificates
- Live tutor sessions
- AI chat assistant with clear labelling that replies are AI-generated
- Offline mode: local storage first, sync when back online, conflict rules written down
- Analytics: track the 3–5 events that prove the app is working

## D. Data model [REAL]

### User

| Field | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| name | text |  |
| email | text | unique, login |
| password_hash | text | never store plain passwords |
| avatar_url | text | optional |
| role | enum | user / admin |
| created_at | timestamp |  |

### Course

| Field | Type | Notes |
|---|---|---|
| id | uuid |  |
| title | text |  |
| description | text |  |
| level | enum | beginner / intermediate / advanced |
| cover_url | text |  |

### Lesson

| Field | Type | Notes |
|---|---|---|
| id | uuid |  |
| course_id | uuid → Course |  |
| title | text |  |
| content | text / video url |  |
| sort_order | integer |  |

### Progress

| Field | Type | Notes |
|---|---|---|
| id | uuid |  |
| user_id | uuid → User |  |
| lesson_id | uuid → Lesson |  |
| completed_at | timestamp |  |

### AiSession

| Field | Type | Notes |
|---|---|---|
| id | uuid |  |
| user_id | uuid → User |  |
| title | text | auto from first message |
| created_at | timestamp |  |

### AiMessage

| Field | Type | Notes |
|---|---|---|
| id | uuid |  |
| session_id | uuid → AiSession |  |
| role | enum | user / assistant |
| body | text |  |
| created_at | timestamp |  |

### SyncQueue

| Field | Type | Notes |
|---|---|---|
| id | uuid |  |
| record_type | text |  |
| record_id | uuid |  |
| operation | enum | create / update / delete |
| synced_at | timestamp | null while pending |

### AnalyticsEvent

| Field | Type | Notes |
|---|---|---|
| id | uuid |  |
| user_id | uuid → User | nullable |
| event_name | text | e.g. booking_completed |
| properties | json |  |
| created_at | timestamp |  |

### Notification

| Field | Type | Notes |
|---|---|---|
| id | uuid |  |
| user_id | uuid → User |  |
| title | text |  |
| body | text |  |
| read_at | timestamp |  |
| created_at | timestamp |  |

## E. User flows [REAL]

### Flow 1 — First run — from stranger to set up
1. Land on the welcome screen and understand the point in five seconds: learn in short sessions and track progress.
2. No account wall: start using it right away, sign up only when there's something worth saving.
3. A short setup (2–3 questions max) tuned for students cramming for exams.
4. Arrive at the main screen with one obvious first action, not an empty void.

### Flow 2 — Core action — the reason it exists
1. Pick a course at the right level
2. Open the next lesson
3. Finish and mark it complete
4. See progress and the next step

### Flow 3 — Come back — the return loop
1. A useful notification (never spam) brings them back at the right moment.
2. History, favourites or past activity is one tap away — the app remembers so they don't have to.
3. When they hit the subscription limit, the upgrade offer explains the value before the price.
4. They leave with the job done and a reason to return tomorrow.

## F. Tech stack [RESEARCH — check current pricing]

| Layer | Recommendation | Cost |
|---|---|---|
| iOS app | SwiftUI in Xcode — Apple's current standard, fast to build phone-first screens | Free tools; Apple Developer Program ≈ US$99/year to ship on the App Store (check current price) |
| On-device data | SwiftData (or Core Data) so the app works instantly and offline | Free, built into iOS |
| Backend + database | Supabase or Firebase (auth, Postgres/Firestore, file storage in one), or a small Node API if you want full control | Free tiers exist on both — check current limits before you rely on them; expect a small monthly bill at real usage |
| Push | APNs via Apple, sent from your backend or Firebase Cloud Messaging | Free to send; the work is in not spamming |
| AI assistant | A hosted model API (e.g. Muse / OpenAI) called from your backend — never ship the API key in the app | Pay per use — set a monthly cap and cache common answers |
| Analytics | Plausible or PostHog for privacy-respecting event tracking | Free / low-cost tiers; avoid collecting what you won't use |

## G. Build plan [CONCEPT — estimates, not quotes]

### Phase 1 — MVP: prove the core (≈ 16 days)
- [ ] Set up the project skeleton: Xcode + SwiftUI tabs in the playful style
- [ ] Build the core screens: Learn, Course detail, Lesson, Progress
- [ ] Wire the data model (User, Course, Lesson, Progress…) with real save/load
- [ ] Guest-first flow — no account wall in v1
- [ ] Put it in front of 3–5 real people from your audience and watch, don't explain

### Phase 2 — Polish: make it trustworthy (≈ 7 days)
- [ ] The Should-have list: quizzes with instant feedback
- [ ] Empty, loading and error states on every screen — no blank pages, no spinner forever
- [ ] Phone-first pass: big tap targets, readable type, works on a slow connection
- [ ] Wire the subscription model end to end, including refunds/cancel
- [ ] Privacy page and terms in plain language; only collect data you actually use

### Phase 3 — Launch: ship it properly (≈ 4 days)
- [ ] App Store listing: screenshots, description, privacy labels filled in honestly
- [ ] TestFlight beta with 5–10 people; fix crashes before review
- [ ] Submit for App Review with demo account notes if login is required
- [ ] Launch, watch reviews daily for the first two weeks, ship a fast 1.0.1

## H. Risks & checks [RESEARCH]

- **Estimates are rough.** The day counts assume one builder, no surprises, and the MVP scope above. Every feature you add mid-build costs more than it looks — write it in the Later list instead.
- **Validate before you build big.** Show this blueprint (or a clickable mock) to 5 people in your audience. If they don't ask when they can use it, shrink the idea before writing code.
- **App Store review is a gate.** Apple reviews every release; budget days, not hours, and read the current guidelines on login, payments and privacy labels before you submit. A rejection is normal — fix and resubmit.
- **AI answers can be wrong.** Label AI output as AI, keep a human-checkable source where it matters, and cap API spend so a busy day can't empty the account.
- **Push permission is one-shot.** If someone taps Don't Allow, you mostly can't ask again. Earn it: ask after they've seen value, and say exactly what you'll send.

---
Blueprints are generated in your browser from proven app patterns. Estimates are rough guides, not quotes.
Stamps: REAL = standard proven pattern · RESEARCH = needs checking · CONCEPT = idea to validate.