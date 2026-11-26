# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

Primary: residents of a boarding house (kos) or dorm whose management provides a laundry service with a monthly quota. They are typically students or young workers who live alone with a limited number of clothes, so they depend on knowing when laundry is ready. Their job: submit laundry, check its progress, and know how much quota is left.

Secondary: the kos manager or laundry staff, who work through the queue and update each order's status.

When the two conflict, design for residents first.

## Product Purpose

Residents do not know when their laundry will be done. Checking too early wastes a trip; checking too late can leave them without clean clothes. They also have no record of their remaining monthly quota. LaundryAlert shows each order's status, notifies the resident when it is finished, and tracks the quota automatically.

Success means a resident can submit laundry and follow its status without asking staff, is notified when it is ready, sees an accurate remaining quota, and staff can move orders through their stages easily. The whole flow must be demonstrable end to end.

## Positioning

Order status and the monthly kos laundry quota in one place, updated by the staff who handle the laundry.

## Operating Context

- A resident drops off clothes and records the submission with an estimated weight and an optional photo.
- Staff advance the order through `diterima → diproses → selesai → diambil`.
- The resident receives a notification at `selesai` and collects the laundry.
- This is a university course prototype.

## Capabilities and Constraints

- Built: login and registration, resident dashboard, submission with photo, detail and progress, edit and delete, history, staff queue with filter, status updates, local notification at `selesai`, diagnostic log.
- Quota: 10 kg per resident per calendar month (Asia/Jakarta), counted from submission time; every submission that month counts.
- Weight must be above zero, have at most two decimals (comma or dot), and not exceed the remaining quota.
- Status only moves forward one step at a time, and only an admin can change it.
- Currently simplified: custom auth token, local notifications without a push server, JSON-file storage on the backend. Firebase Auth, Firestore and push are planned, not built.
- Out of scope: online payments, automatic finish-time estimates, multiple branches, resident-staff chat, ratings and reviews, multiple admin permission levels, rent billing integration.
- Stack: React Native with Expo, TypeScript, React Navigation, a small REST backend. The web build is used for development; Android is the target.

## Brand Commitments

- Name: LaundryAlert, recorded as a working title in the original brief.
- All on-screen text is in Indonesian.

## Evidence on Hand

- Product brief: `docs/product-brief.md`.
- Feature and test status: `checklist_mvp.md`.
- Screenshots: `docs/screenshots/`, `docs/ui-quality/`, `docs/prototype-demo.jpg`.
- Demo accounts and seed data: `HowToRun.md`, `src/features/laundry/data/seed.ts`.
- No user research, testimonials or usage data exist; do not invent any.

## Product Principles

1. A resident should learn the state of their laundry without having to ask anyone.
2. Remaining quota must always be accurate and visible when it affects a decision.
3. Show only status that has actually been recorded; never imply an estimated finish time.
4. Keep staff status updates quick and hard to get wrong, without letting them outrank resident needs.
5. Stay within the core scope; add nothing from the out-of-scope list.
