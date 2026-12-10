# Testing & Verification Guide

## Commands

- `npm test` — Vitest unit, engine, policy, API route, and React Testing Library component tests (`28` cases across `5` files).
- `npm run test:e2e` — Playwright Chromium E2E suite (`3` specs: WCAG 2.2 AA `@axe-core/playwright` scans at desktop & `320px`, A/B/C proposal approval happy path, and Gemini failure + bilingual/motion controls).
- `npm run smoke` — Boots `next start`, checks HTML, CSP/`X-Frame-Options` headers, `401` unauthenticated guard, demo session minting, and `/api/explain`.
- `npm run score` — Runs [scripts/score-check.mjs](scripts/score-check.mjs) across all six judged dimensions.

## Suite Map

- [tests/schemas.test.ts](tests/schemas.test.ts) — Zod valid/invalid payloads and same-facility guard (`7` tests).
- [tests/engine.test.ts](tests/engine.test.ts) — 90-day A/B/C scenario, FEFO expiry, zero consumption, expired batches, donor safety cover cutoff, procurement fallback (`5` tests).
- [tests/decisionPolicy.test.ts](tests/decisionPolicy.test.ts) — Role RBAC, rejection anti-repeat state hash, prompt sanitization (`3` tests).
- [tests/routes.test.ts](tests/routes.test.ts) — `401`/`403`/`400`/`200`/`201`/`409` routes, approval batch transfer + audit log, 503 model failover, hash cache hit, rule-based fallback (`9` tests).
- [tests/components.test.tsx](tests/components.test.tsx) — Landmarks, `aria-live="polite"`, `role="note"`, approver vs requester UI, semantic tables (`4` tests).
- [tests/e2e/mediflow.spec.ts](tests/e2e/mediflow.spec.ts) — Real Chromium E2E + `@axe-core/playwright` zero-violation checks (`3` tests).

## What Is Not Covered Here

- Live Google Gemini calls inside automated CI (Vitest mocks `@google/genai` for deterministic offline testing; live `gemini-3.5-flash-lite` structured generation and cache-hit verification passed against both `.env.local` and the Vercel production deployment).
- Live Firebase Auth popup sign-in and interactive Google OAuth consent in Chromium (Firebase project `mediflow-supply-2026`, Standard `(default)` Firestore in `asia-south1`, deny-all [firestore.rules](firestore.rules), and Google Sign-In authorized domains are provisioned and verified via live Admin SDK seeding and `POST /api/auth/firebase`; automated Vitest and Playwright runs use `MEDIFLOW_STORAGE_MODE=memory` so CI and tests stay credential-free and never mutate live Firestore state).

See [test-results.txt](test-results.txt) for verbatim captured command outputs.
