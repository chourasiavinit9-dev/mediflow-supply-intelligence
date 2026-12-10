# MediFlow — AI Medicine Supply Intelligence

[![CI](https://github.com/chourasiavinit9-dev/mediflow-supply-intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/chourasiavinit9-dev/mediflow-supply-intelligence/actions/workflows/ci.yml)

**Live Demo:** https://mediflow-supply-intelligence.vercel.app

A hospital pharmacy runs out of an essential medicine while a nearby facility holds surplus stock that risks expiring unused. MediFlow predicts shortages using deterministic EWMA demand forecasting, detects FEFO expiry waste, recommends constraint-checked transfers, and uses Gemini to explain every decision.

**Disclaimer:** Simulated supply-chain data only. Decision support only — not medical advice. Human approver sign-off is required before any transfer or procurement.

## Contents

1. [Chosen Vertical](#1-chosen-vertical)
2. [Approach & Context-to-Decision Logic](#2-approach--context-to-decision-logic)
3. [Core Algorithm & Workflow](#3-core-algorithm--workflow)
4. [How the Solution Works](#4-how-the-solution-works)
5. [End-to-End User Journey](#5-end-to-end-user-journey)
6. [Technology Stack](#6-technology-stack)
7. [Assumptions Made](#7-assumptions-made)
8. [Security & Defence Architecture](#8-security--defence-architecture)
9. [Accessibility](#9-accessibility)
10. [Google Services Used & Setup](#10-google-services-used--setup)
11. [Project Directory Structure](#11-project-directory-structure)
12. [Automated Test Results Scoreboard](#12-automated-test-results-scoreboard)
13. [Final Evaluation Scorecard](#13-final-evaluation-scorecard)
14. [How Each Criterion Is Met](#14-how-each-criterion-is-met)
15. [License](#15-license)

## 1. Chosen Vertical

**Healthcare supply-chain coordinator** — built for three verified personas:

- **Hospital Pharmacist (`PHARMACIST`)**: views assigned facility inventory/forecasts and submits transfer requests.
- **Regional Supply Manager (`SUPPLY_MANAGER`)**: monitors all 6 facilities, inspects cross-network risk, and proposes transfers.
- **Authorised Approver (`APPROVER`)**: audits constraint checks and approves or rejects transfer proposals.

## 2. Approach & Context-to-Decision Logic

MediFlow runs a deterministic TypeScript engine first and constrains Gemini (`@google/genai`) to explaining computed figures only.

| Context Input             | Condition                                            | Deterministic Decision                                                                                              | Implementation                                          |
| ------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| **Role**                  | `PHARMACIST` / `SUPPLY_MANAGER` / `APPROVER`         | Pharmacist scoped to own facility & requests; Manager views all & requests; only Approver decides (`403` otherwise) | [decisionPolicy.ts](src/lib/engine/decisionPolicy.ts)   |
| **Time to stockout**      | `<=5d` / `<=10d` / `<=20d` (essential)               | Classifies `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`                                                                      | [stockoutRisk.ts](src/lib/engine/stockoutRisk.ts)       |
| **Expiry horizon**        | FEFO cumulative demand vs expiry                     | Flags `EXPIRED_DISPOSE`, `TRANSFER_OUT`, `DISCOUNT_OR_RETURN`, `USE_FIRST`, `MONITOR`                               | [expiryRisk.ts](src/lib/engine/expiryRisk.ts)           |
| **Medicine criticality**  | `isEssential: true` vs `false`                       | Essential medicines enforce `10d` safety stock (vs `5d`) and `+20` transfer priority                                | [surplus.ts](src/lib/engine/surplus.ts)                 |
| **Transport constraints** | Route availability, cold-chain, capacity, shelf life | Blocks transfers expiring `<5d` post-arrival, exceeding capacity, or dropping donor below safety cover              | [transferMatcher.ts](src/lib/engine/transferMatcher.ts) |
| **Previous decisions**    | Rejected proposal with unchanged `stateHash`         | Prevents re-proposing rejected `(donor, recipient, medicine)` pair until stock/history changes                      | [decisionPolicy.ts](src/lib/engine/decisionPolicy.ts)   |

## 3. Core Algorithm & Workflow

Everything that produces a number runs in pure TypeScript ([`networkEngine.ts`](src/lib/engine/networkEngine.ts) wires the stages). Gemini only explains the result.

1. **Forecast** ([forecast.ts](src/lib/engine/forecast.ts)): EWMA of daily consumption (`alpha = 0.28`) times a weekday factor learned from history (weight `0.35`, clamped `0.75..1.35`). Demand below a noise floor counts as zero.
2. **Days of cover and risk** ([stockoutRisk.ts](src/lib/engine/stockoutRisk.ts)): `cover = usable stock / effective daily demand`, ignoring expired batches. Essential medicines are `CRITICAL <= 5d`, `HIGH <= 10d`, `MEDIUM <= 20d`; standard ones use tighter bands (`3 / 8 / 16`).
3. **FEFO expiry** ([expiryRisk.ts](src/lib/engine/expiryRisk.ts)): batches are consumed earliest-expiry first against forecast demand; units that cannot sell before expiry are "at risk" and get an action (`USE_FIRST`, `TRANSFER_OUT`, `DISCOUNT_OR_RETURN`, `EXPIRED_DISPOSE`, `MONITOR`).
4. **Donor surplus** ([surplus.ts](src/lib/engine/surplus.ts)): stock above a safety reserve (`10` days essential, `5` standard, plus a `14`-day donor hold) is transferable.
5. **Transfer matching** ([transferMatcher.ts](src/lib/engine/transferMatcher.ts)): for each `CRITICAL`/`HIGH` recipient, candidate donors must pass four checks: stock available, enough shelf life after arrival, donor keeps safety cover, route is available with capacity and cold chain. Passing candidates are scored on quantity coverage, expiry rescue, donor cover, distance and criticality.
6. **Procurement** ([procurementPlanner.ts](src/lib/engine/procurementPlanner.ts)): reorder quantity and date from demand, supplier lead time and safety stock; suggests the transfer first when it arrives sooner than the supplier.
7. **Governance** ([decisionPolicy.ts](src/lib/engine/decisionPolicy.ts), [supplyService.ts](src/lib/services/supplyService.ts)): role checks, a state hash that stops a rejected transfer being re-proposed until stock changes, and an append-only audit entry for every decision.

```text
request -> secureRoute (verify actor) -> supplyService (scope by role)
        -> engine: forecast -> risk -> FEFO -> surplus -> matcher -> procurement
        -> proposals (PENDING) -> Approver decides -> stock batches move + audit log
        -> Explain: engine figures -> one Gemini call (or rule-based text) -> Zod check -> cache
```

## 4. How the Solution Works

```text
90-Day Seeded History + Batches -> Forecast (EWMA + Weekday) + FEFO Expiry Engine
  -> Surplus & Constraint-Checked Transfer Matcher -> Procurement Planner (Transfer-First)
  -> Gemini explanation (or rule-based fallback) -> Authorised Approver -> Audit Log
```

The server renders the first dashboard from a verified session (or a default demo actor), the client refreshes only after an action, and every mutation goes through the same `secureRoute` -> service -> engine -> store path described in [ARCHITECTURE.md](ARCHITECTURE.md).

## 5. End-to-End User Journey

1. **Open the app.** No login is needed; a signed demo session is issued and the dashboard loads for the default Regional Supply Manager.
2. **Read the risk heatmap.** Facility A shows Medicine X as `CRITICAL` (about 4 days of cover); the risk bar and table both state the counts in text.
3. **Check expiry.** The FEFO table shows Facility B's near-expiry Medicine X batch flagged `TRANSFER_OUT`.
4. **Ask "Why?".** Pick Facility A and Medicine X (or a scenario preset) and press the explain button. One Gemini call returns a validated explanation, labelled `Gemini (model)` or `Rule-based` if no key or all models fail; repeating the request is a labelled cache hit.
5. **Request a transfer.** As the Hospital Pharmacist (or Manager) request Facility B -> Facility A. The four constraint checks are shown as pass/fail text. A rejected pair cannot be re-proposed until stock changes.
6. **Approve or reject.** Switch to Authorised Approver, add a note, approve. The donor batch is reduced, a new batch appears at the recipient, and `PROPOSAL_APPROVED` is written to the audit log. Pharmacists and Managers get `403` if they try.
7. **Plan procurement.** The procurement table recommends transfer-first or a supplier order with a date and quantity.
8. **Switch language or pause motion.** `EN` / `हिन्दी` and the pause-animations button work at any point.

## 6. Technology Stack

| Layer         | Technology                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| App framework | Next.js 16 (App Router, Turbopack, `src/proxy.ts`), React 19, TypeScript 5 (`strict`)                                      |
| UI            | Tailwind CSS 4, `lucide-react` icons, inline SVG (no chart library)                                                        |
| Validation    | Zod 4 on every request, session payload and AI output                                                                      |
| AI            | Gemini via `@google/genai` (structured JSON output, model fallback list)                                                   |
| Auth and data | Signed `HttpOnly` HMAC sessions, Firebase Auth + Firestore through `firebase-admin` (optional), in-memory store by default |
| Quality       | ESLint 9 (`--max-warnings 0`), Prettier, knip, `tsc --noEmit`                                                              |
| Testing       | Vitest 5 + Testing Library + v8 coverage, Playwright + `@axe-core/playwright`, smoke script                                |
| CI            | GitHub Actions: lint, typecheck, format, exports, coverage, build, E2E, gate, audit                                        |
| Runtime       | Node.js `>= 22`                                                                                                            |

## 7. Assumptions Made

- **Simulated data**: Deterministic Mulberry32 seed across 6 facilities (`FAC-A`..`FAC-F`) and 4 medicines (`MED-X`, `MED-Y`, `MED-Z`, `MED-W`) with 90 days of history; demo scenario seeds Facility A/B/C exact stock (`5/100/20`, `80/10/15`, `20/15/120`).
- **Forecast method**: EWMA (`alpha = 0.28`) modulated by weekday ratio (`weight = 0.35`, clamped `0.75..1.35`).
- **Safety-stock rule**: `10` days for essential medicines, `5` days for standard, plus `14` days donor hold horizon.
- **Transport model**: Point-to-point distance, transit hours, unit capacity, and cold-chain capability flags.
- **Auth for the demo**: `/api/auth/demo` lets a reviewer pick any role without signing in; it is a demo convenience, not a production auth model (see [SECURITY.md](SECURITY.md#known-limits)).
- **Scope of advice**: outputs are decision support on simulated data and are not clinical guidance.
- **Single-instance caches**: the rate limiter and AI cache live in process memory.

## 8. Security & Defence Architecture

| Layer             | Control                                                                                                                                                  | Where                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Identity          | Role and facility come only from a signed `HttpOnly` cookie or a server-verified Firebase ID token; request bodies never set identity                    | [session.ts](src/lib/auth/session.ts)                                                      |
| Session integrity | HMAC-SHA256 with timing-safe compare, Zod-validated payload, expiry, per-process random key when no 32+ character secret is set                          | [session.ts](src/lib/auth/session.ts)                                                      |
| Authorisation     | Pharmacist scoped to own facility; only Approver can decide; `403` otherwise                                                                             | [decisionPolicy.ts](src/lib/engine/decisionPolicy.ts)                                      |
| Input             | Zod on every body and on the proposal id path parameter; streaming body cap (`64 KB`, `413`)                                                             | [schemas.ts](src/lib/schemas.ts), [validation.ts](src/lib/auth/validation.ts)              |
| AI                | Question sanitised and length-capped, passed as JSON data; output Zod-validated; fallback never cached                                                   | [sanitize.ts](src/lib/security/sanitize.ts), [aiPrompts.ts](src/lib/services/aiPrompts.ts) |
| Browser           | Per-request nonce CSP with `strict-dynamic`, `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, restrictive `Permissions-Policy` | [proxy.ts](src/proxy.ts), [csp.ts](src/lib/security/csp.ts)                                |
| Abuse             | Sliding-window rate limits on auth (`20/min`) and AI (`12/min`)                                                                                          | [rateLimit.ts](src/lib/security/rateLimit.ts)                                              |
| Errors            | Typed codes and generic messages; no `err.message` or stack in responses                                                                                 | [errors.ts](src/lib/errors.ts)                                                             |
| Data              | Firestore rules deny all client access; writes go through Admin SDK; append-only audit log                                                               | [firestore.rules](firestore.rules)                                                         |
| Supply chain      | `server-only` in every route, secrets only from env, `npm audit --audit-level=high` in CI                                                                | [.env.example](.env.example)                                                               |

Known limits (open demo endpoint, per-instance limiter and cache) are listed in [SECURITY.md](SECURITY.md#known-limits).

## 9. Accessibility

### Accessibility standard

MediFlow targets **WCAG 2.2 Level AA**. Conformance is checked by automated tooling only (axe with the `wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa` tags plus Testing Library assertions); no manual audit or screen-reader test has been performed, and no AAA claim is made. Details: [ACCESSIBILITY.md](ACCESSIBILITY.md).

### Compliance baseline & core principles

- **Perceivable**: status is never colour alone; every risk, expiry and proposal state has an icon and a text label.
- **Operable**: everything works from the keyboard; interactive targets are at least `44px` tall; motion can be paused.
- **Understandable**: plain labels, errors in text, and English plus Hindi UI copy.
- **Robust**: native elements first, ARIA only where it adds meaning (`aria-pressed`, `aria-live`, `role="status"`, `role="alert"`).

### Semantic HTML & landmark structure

`<html lang="en">`, a skip link to `#main-content` as the first focusable element, one `<header>`, `<nav aria-label="Section navigation">`, one `<main id="main-content">`, a `<footer>`, a single `<h1>` and ordered `<h2>` section headings. The subtree switches to `lang="hi"` when Hindi is selected so screen readers use the right voice. See [layout.tsx](src/app/layout.tsx) and [MediFlowShell.tsx](src/components/mediflow/MediFlowShell.tsx).

### Twin representation rule for data visualisation

Every visual has a text twin. The risk-mix bar is an SVG with `role="img"` and an `aria-label` listing the counts, and the same counts are printed beside it. The heatmap itself is a real `<table>` with a `<caption>`, column and row scopes, and text risk badges, so no information exists only in a graphic. See [RiskHeatmapPanel.tsx](src/components/mediflow/RiskHeatmapPanel.tsx).

### Keyboard navigation & visible focus indicator

All controls are native buttons, links, inputs and selects, so Tab order follows the DOM. A global `:focus-visible` rule draws a `3px` dark outline with a `2px` offset ([globals.css](src/app/globals.css)). The Playwright suite checks that the skip link is the first Tab stop.

### ARIA live regions & dynamic announcements

AI explanations and loading states render in `role="status"` with `aria-live="polite"` and `aria-atomic`; failures render in `role="alert"`. Language and motion toggles expose their state with `aria-pressed`. See [ExplainConsole.tsx](src/components/mediflow/ExplainConsole.tsx).

### Form accessibility & explicit label associations

Every field has a visible `<label htmlFor>` bound to the control `id` ([FormFields.tsx](src/components/mediflow/FormFields.tsx)); the approval note has a per-proposal accessible name; free-text inputs carry `maxLength` matching the server limits.

### Contrast ratios & multilingual / RTL support

Colour contrast is verified by axe on the live page at desktop and `320px` widths and in Hindi, rather than by hand-typed ratios. The interface ships in English and Hindi, both left-to-right, with the correct `lang` per language. **No right-to-left locale (for example Arabic or Urdu) is shipped, and `dir="rtl"` layout is not implemented or tested**; adding one would need a `dir` attribute per locale and a logical-property pass over the CSS.

## 10. Google Services Used & Setup

- **Gemini (`@google/genai`)**: Structured explanation & 503 failover in [aiService.ts](src/lib/services/aiService.ts).
- **Firebase Auth & Cloud Firestore (`firebase`, `firebase-admin`, [firestore.rules](firestore.rules))**: Server-side `verifyIdToken` in [session.ts](src/lib/auth/session.ts) and Firestore Admin adapter in [firestoreStore.ts](src/lib/data/firestoreStore.ts); runs credential-free by default via [memoryStore.ts](src/lib/data/memoryStore.ts) and no-login demo roles.

```bash
npm install
cp .env.example .env.local   # optional: add GEMINI_API_KEY / Firebase keys
npm run dev                  # http://localhost:3000
npm run lint && npm run typecheck && npm run test:coverage && npm run test:e2e && npm run score
```

### Code Map

| Folder                       | Responsibility                                                        | Entry File                                                     |
| ---------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------- |
| `src/app/api/**`             | Authenticated Next.js 16 route handlers                               | [route.ts](src/app/api/dashboard/route.ts)                     |
| `src/lib/engine/**`          | Pure forecast, stockout, expiry, transfer, procurement & policy logic | [networkEngine.ts](src/lib/engine/networkEngine.ts)            |
| `src/lib/services/**`        | RBAC orchestration, proposal transactions, Gemini client and prompts  | [supplyService.ts](src/lib/services/supplyService.ts)          |
| `src/lib/data/**`            | Store abstraction (default in-memory + Firestore Admin)               | [store.ts](src/lib/data/store.ts)                              |
| `src/lib/auth/**`            | Signed `HttpOnly` demo sessions, `verifyIdToken`, `secureRoute`       | [session.ts](src/lib/auth/session.ts)                          |
| `src/components/mediflow/**` | Neo-bento accessible UI (`EN`/`हिन्दी`, live regions, inline SVG)      | [MediFlowShell.tsx](src/components/mediflow/MediFlowShell.tsx) |

## 11. Project Directory Structure

```text
.
├── README.md  ARCHITECTURE.md  SECURITY.md  TESTING.md  CODE_QUALITY.md
├── EFFICIENCY.md  ACCESSIBILITY.md  PROBLEM_ALIGNMENT.md  API_DOCS.md  AI.md  SCORECARD.md
├── LICENSE  test-results.txt  .env.example
├── firestore.rules  firebase.json  firestore.indexes.json
├── next.config.ts  eslint.config.mjs  knip.json  vitest.config.mts  playwright.config.ts
├── .github/workflows/ci.yml          CI: lint, types, format, exports, coverage, build, E2E, gate, audit
├── scripts/
│   ├── score-check.mjs               pre-submit gate (npm run score)
│   └── smoke.mjs                     boots the production build and probes key routes
├── src/
│   ├── proxy.ts                      per-request nonce CSP
│   ├── app/
│   │   ├── layout.tsx  page.tsx  globals.css
│   │   └── api/                      auth/{demo,firebase,logout}, dashboard, explain, proposals, proposals/[id]
│   ├── components/mediflow/          shell, header, hero, heatmap, expiry, proposals, procurement/audit, explain, badges, state hook
│   └── lib/
│       ├── auth/                     session.ts (secureRoute, tokens), validation.ts (capped body)
│       ├── data/                     store.ts, memoryStore.ts, firestoreStore.ts, seedDataset.ts
│       ├── engine/                   pure logic: forecast, stockoutRisk, expiryRisk, surplus, transferMatcher, procurementPlanner, decisionPolicy, networkEngine, seed data
│       ├── firebase/                 admin.ts, client.ts
│       ├── security/                 csp.ts, rateLimit.ts, sanitize.ts
│       ├── services/                 supplyService, aiService, geminiClient, aiPrompts, snapshotScope, auditEntry
│       └── constants.ts  schemas.ts  types.ts  errors.ts  logger.ts
└── tests/                            14 Vitest files + e2e/mediflow.spec.ts (Playwright + axe)
```

## 12. Automated Test Results Scoreboard

Verified via `npm run test:coverage` (Vitest 5, 14 files) and `npm run test:e2e` (Playwright). Verbatim output: [test-results.txt](test-results.txt).

| Test Suite                             | Purpose                                                                              | Tests   | Status                  |
| -------------------------------------- | ------------------------------------------------------------------------------------ | ------- | ----------------------- |
| `tests/engine.test.ts`                 | A/B/C scenario, EWMA, risk tiers, donor safety cut-off                               | 5       | ✅ 5 / 5 Passed         |
| `tests/engineEdgeCases.test.ts`        | Risk-tier boundaries, FEFO, surplus, procurement, policy, seed reproducibility       | 31      | ✅ 31 / 31 Passed       |
| `tests/transferMatcher.test.ts`        | Each transfer constraint, capacity, FEFO batch choice, ranking                       | 11      | ✅ 11 / 11 Passed       |
| `tests/decisionPolicy.test.ts`         | Role access, rejected-repeat guard                                                   | 3       | ✅ 3 / 3 Passed         |
| `tests/schemas.test.ts`                | Zod valid, invalid and edge payloads                                                 | 7       | ✅ 7 / 7 Passed         |
| `tests/session.test.ts`                | Signed tokens: forgery, tamper, expiry, secret rotation                              | 13      | ✅ 13 / 13 Passed       |
| `tests/csp.test.ts`                    | Nonce CSP directives                                                                 | 4       | ✅ 4 / 4 Passed         |
| `tests/sanitize.test.ts`               | Prompt sanitising, rate limiter                                                      | 6       | ✅ 6 / 6 Passed         |
| `tests/utilities.test.ts`              | Dates, hashing, rounding, typed errors                                               | 5       | ✅ 5 / 5 Passed         |
| `tests/routes.test.ts`                 | Auth, roles, approval and audit, Gemini fallback and cache                           | 9       | ✅ 9 / 9 Passed         |
| `tests/routesSecurity.test.ts`         | `413`, `429`, generic `500`, id validation, one AI call per action                   | 14      | ✅ 14 / 14 Passed       |
| `tests/components.test.tsx`            | Landmarks, live regions, semantic tables                                             | 4       | ✅ 4 / 4 Passed         |
| `tests/componentsInteraction.test.tsx` | Badges, forms, controls, ARIA state, EN/HI                                           | 18      | ✅ 18 / 18 Passed       |
| `tests/clientState.test.tsx`           | API client errors, state hook                                                        | 9       | ✅ 9 / 9 Passed         |
| **Unit total**                         |                                                                                      | **139** | ✅ **139 / 139 Passed** |
| `tests/e2e/mediflow.spec.ts`           | Real Chromium: axe at desktop, 320px and Hindi, happy path, keyboard, Gemini failure | 5       | ✅ 5 / 5 Passed         |

Coverage (v8): statements `93.8%`, branches `84.17%`, functions `93.88%`, lines `95.86%`. Other checks (all pass): `npm run lint`, `typecheck`, `format:check`, `check:exports`, `build`, `smoke`, and `npm run score` (`0 failing, 0 warnings`).

Not covered: live Gemini and live Firebase calls (mocked), human screen-reader testing. See [TESTING.md](TESTING.md).

## 13. Final Evaluation Scorecard

Self-assessment against this repo's own gate, not an external grade. Score is the `npm run score` section result; the last column states the main remaining limit.

| Category             | Score | Target Standard                                                                | Primary Evidence                                                           | Main remaining limit                               |
| -------------------- | ----- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | -------------------------------------------------- |
| 1. Code Quality      | PASS  | Strict TypeScript, zero lint warnings, functions `<= 25` lines, files `<= 300` | [CODE_QUALITY.md](CODE_QUALITY.md), `tsconfig.json`, `eslint.config.mjs`   | Longest file is 288 of 300 lines                   |
| 2. Security          | PASS  | Verified identity, Zod everywhere, nonce CSP, deny-all Firestore               | [SECURITY.md](SECURITY.md), `session.ts`, `proxy.ts`, `firestore.rules`    | Demo endpoint open by design; limiter per instance |
| 3. Efficiency        | PASS  | One AI call per action, SHA-256 keyed cache, lazy panels, inline SVG           | [EFFICIENCY.md](EFFICIENCY.md), `aiService.ts`, about 720 KiB client JS    | Cache per instance without Firestore               |
| 4. Testing           | PASS  | 139 unit + 5 E2E, coverage thresholds enforced                                 | [TESTING.md](TESTING.md), `tests/`, `npm run test:coverage`                | Live Gemini and Firebase not exercised             |
| 5. Accessibility     | PASS  | WCAG 2.2 AA via axe, zero violations                                           | [ACCESSIBILITY.md](ACCESSIBILITY.md), semantic tags, text twins            | No manual screen-reader audit; no RTL locale       |
| 6. Problem Alignment | PASS  | Requirement to file to test traceability                                       | [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md), [SCORECARD.md](SCORECARD.md) | Simulated data only                                |

## 14. How Each Criterion Is Met

| Dimension         | Evidence Document                            | Key Metric / Enforcement                                                     |
| ----------------- | -------------------------------------------- | ---------------------------------------------------------------------------- |
| Code Quality      | [CODE_QUALITY.md](CODE_QUALITY.md)           | `strict: true`, zero `any`, `--max-warnings 0`, `knip` clean                 |
| Security          | [SECURITY.md](SECURITY.md)                   | `server-only`, signed sessions, Zod everywhere, nonce CSP, deny-all rules    |
| Efficiency        | [EFFICIENCY.md](EFFICIENCY.md)               | 1 AI call/action, SHA-256 keyed cache, `next/dynamic`, inline SVG            |
| Testing           | [TESTING.md](TESTING.md)                     | 139 Vitest tests (93.8% statements) + 5 Playwright/axe tests + smoke + CI    |
| Accessibility     | [ACCESSIBILITY.md](ACCESSIBILITY.md)         | WCAG 2.2 AA (`axe` 0 violations), skip link, `aria-live`, `EN`/`हिन्दी`       |
| Problem Alignment | [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) | 100% requirement-to-file-to-test traceability + [SCORECARD.md](SCORECARD.md) |

## 15. License

Released under the [MIT License](LICENSE).
