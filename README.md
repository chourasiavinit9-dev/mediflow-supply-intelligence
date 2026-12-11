# MediFlow — AI Medicine Supply Intelligence

[![CI](https://github.com/chourasiavinit9-dev/mediflow-supply-intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/chourasiavinit9-dev/mediflow-supply-intelligence/actions/workflows/ci.yml)

A hospital pharmacy runs out of an essential medicine while a nearby facility holds unused stock of it, because the two cannot see, predict or coordinate their inventory. MediFlow forecasts shortages days ahead, flags stock that will expire unused, proposes constraint-checked transfers for an authorised approver, and has Gemini explain each decision over numbers computed by a deterministic engine.

**Hosted demo (Vercel, deployed from this repo; may lag `main`):** https://mediflow-supply-intelligence.vercel.app

**Disclaimer:** Simulated supply-chain data only. Decision support only, not medical advice. A human approver must sign off before any transfer or procurement; nothing is executed automatically.

## Contents

[Vertical](#1-chosen-vertical) · [Approach and logic](#2-approach-and-context-to-decision-logic) · [How it works](#3-how-it-works) · [Worked example](#4-the-worked-example-facilities-a-b-and-c) · [Five core features](#5-where-each-core-feature-lives) · [Assumptions](#6-assumptions) · [Setup and tests](#7-setup-and-test-commands) · [Code map](#8-code-map) · [Stack and Google services](#9-technology-and-google-services) · [Criteria](#10-how-each-criterion-is-met) · [Test results](#11-test-results) · [Limits](#12-honest-limits) · [License](#13-license)

## 1. Chosen Vertical

**Healthcare supply-chain coordinator**, with three verified personas:

- **Hospital Pharmacist** (`PHARMACIST`): sees their own facility and requests transfers.
- **Regional Supply Manager** (`SUPPLY_MANAGER`): sees all facilities and requests transfers.
- **Authorised Approver** (`APPROVER`): the only role that approves or rejects a proposal.

## 2. Approach and Context-to-Decision Logic

The engine is pure TypeScript and produces every number. Gemini only explains those numbers, and every number in its answer is checked against the engine facts before it is shown ([AI.md](AI.md)).

| Context input            | Condition                                                                             | Action the engine takes                                                                                                          | Code                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Role**                 | `PHARMACIST` / `SUPPLY_MANAGER` / `APPROVER` (from the verified session)              | Pharmacist scoped to own facility and may request; manager sees all and may request; only the approver decides (`403` otherwise) | [decisionPolicy.ts](src/lib/engine/decisionPolicy.ts), [snapshotScope.ts](src/lib/services/snapshotScope.ts) |
| **Time to stockout**     | essential medicine: `<=5d` CRITICAL, `<=10d` HIGH, `<=20d` MEDIUM; standard `3/8/16d` | Sets the risk tier, orders alerts soonest first, draws the 14-day timeline                                                       | [stockoutRisk.ts](src/lib/engine/stockoutRisk.ts), [riskTimeline.ts](src/lib/engine/riskTimeline.ts)         |
| **Shortage definition**  | tier CRITICAL or HIGH, or stock `<=` reorder point (lead-time demand + safety stock)  | Marks a facility as a transfer recipient and a procurement candidate                                                             | [reorderPoint.ts](src/lib/engine/reorderPoint.ts)                                                            |
| **Expiry horizon**       | FEFO consumption forecast vs batch expiry                                             | `EXPIRED_DISPOSE`, `TRANSFER_OUT`, `DISCOUNT_OR_RETURN`, `USE_FIRST` or `MONITOR` per batch                                      | [expiryRisk.ts](src/lib/engine/expiryRisk.ts)                                                                |
| **Medicine criticality** | `isEssential` true or false                                                           | Donor keeps `10d` (essential) or `5d` (standard) of cover; essential transfers score `+20`                                       | [surplus.ts](src/lib/engine/surplus.ts), [constants.ts](src/lib/constants.ts)                                |
| **Transport**            | route open, cold chain, transit `<=12h`, capacity, shelf life `>=5d` on arrival       | Passes or blocks a candidate; every failed check is shown in the UI                                                              | [transferChecks.ts](src/lib/engine/transferChecks.ts), [transferPair.ts](src/lib/engine/transferPair.ts)     |
| **Faster or cheaper**    | transfer arrival hours vs supplier lead time, simulated cost                          | Procurement says "transfer first" when the transfer wins                                                                         | [procurementPlanner.ts](src/lib/engine/procurementPlanner.ts)                                                |
| **Previous decisions**   | rejected pair with an unchanged state hash                                            | The pair is not proposed again until stock or demand changes                                                                     | [decisionPolicy.ts](src/lib/engine/decisionPolicy.ts)                                                        |

## 3. How It Works

```text
90-day seeded history + batches
   -> forecast (EWMA x weekday)  -> days of cover, stockout date, risk tier
   -> FEFO expiry               -> units at risk, action per batch
   -> donor surplus             -> transfer matcher (6 checks) -> ranked PROPOSED proposals + blocked list
   -> procurement planner       -> reorder qty/date, transfer-first when faster or cheaper
   -> engine facts -> one Gemini call (or labelled rule-based text) -> Zod + number check
   -> Authorised Approver approves or rejects -> stock moves, audit log entry
```

Request path: `route (secureRoute: verify actor, Zod) -> service (scope by role) -> engine (pure) -> store (memory or Firestore)`. Details: [ARCHITECTURE.md](ARCHITECTURE.md).

## 4. The Worked Example (Facilities A, B and C)

Seeded stock (units): Medicine X `A 5 / B 100 / C 20`, Medicine Y `A 80 / B 10 / C 15`, Medicine Z `A 20 / B 15 / C 120`. Press **Load demo scenario** on the home screen: it resets the demo data, signs in as the Regional Supply Manager and explains the first shortage. The page then shows, from the live engine output:

- Facility A runs out of Medicine X in about 4 days (predicted 2026-12-14).
- Facility B has 30 units of Medicine X at risk of expiring (lot BAT-B-X1).
- Proposal B to A: 22 units of X, 24.9 days of shelf life left on arrival, B keeps 63.9 days of cover, 1.5 h transit, pending an authorised approver and never executed automatically.
- Medicine Y is short at B and C with A as donor; Medicine Z is short at A and B with C as donor.

This is reproduced by [scenario.test.tsx](tests/scenario.test.tsx) (engine output) and by the Playwright test `Load demo scenario reproduces the Facility A, B and C worked example exactly` ([mediflow.spec.ts](tests/e2e/mediflow.spec.ts)). The full seed also holds Facilities D to F and a fourth medicine; the worked-example panel lists only A, B and C.

## 5. Where Each Core Feature Lives

Each feature has its own labelled section, linked from the main navigation, with a one-sentence purpose and the problem it solves in real numbers. A **Network** section above them shows every medicine at every facility on one screen (units, days of cover, risk icon and text, soonest-expiring lot). The full requirement-to-test matrix is in [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md).

| Feature                          | Nav link       | What you see                                                                                                                                                                                             |
| -------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Predictive Stockout Intelligence | Stockout       | Alerts by days to stockout, each with an SVG of 30 days of consumption, the forecast line and the stock-out date plus the arithmetic ("5 units ÷ 1.2 units/day = 4.2 days"); 14-day timeline; risk table |
| Medicine Expiry Intelligence     | Expiry         | Per batch: units used before expiry, units likely unused, recommended action (use first, transfer out, return or discount, monitor), units a proposed transfer prevents; avoidable-wastage total         |
| Smart Resource Redistribution    | Redistribution | Ranked `PROPOSED` cards with a PASS/FAIL list for six checks and the wastage each prevents; approver-only Approve/Reject with a required rejection reason; rejected candidates                           |
| Intelligent Procurement Planning | Procurement    | Consumption trend, stock, demand over lead time, safety stock, reorder point, costs, and a "transfer first" statement                                                                                    |
| AI Decision Intelligence         | AI Decision    | Three labelled answers (why a shortage may occur, which facilities are affected, which action reduces risk) plus the expected effect, labelled `AI` or `Rule-based fallback`                             |

## 6. Assumptions

- **Simulated data:** Mulberry32-seeded 90-day history for 6 facilities and 4 medicines; the A/B/C stock table above is exact. No physical intervention.
- **Forecast:** EWMA (`alpha 0.28`) scaled by a learned weekday factor (clamped `0.75..1.35`).
- **Safety stock:** `10` days for essential medicines, `5` for standard, plus a `14`-day donor hold.
- **Transport model:** point-to-point distance, transit hours (max `12`), unit capacity and a cold-chain flag; a shipment must fit the route capacity.
- **Cost model:** `$2.5/km + $15` per transfer and a `$40` purchase-order fee are simulated values used only to compare a transfer with a purchase.
- **Demo auth:** `/api/auth/demo` lets a reviewer pick a role without signing in. It is a demo convenience, not a production auth model ([SECURITY.md](SECURITY.md)).

## 7. Setup and Test Commands

```bash
npm install
cp .env.example .env.local   # optional: GEMINI_API_KEY and Firebase keys
npm run dev                  # http://localhost:3000
```

```bash
npm run lint && npm run typecheck && npm run format:check && npm run check:exports
npm run test:coverage        # Vitest: 218 tests in 27 files
npm run build && npm run test:e2e   # Playwright + axe: 10 tests against next start
npm run smoke                # boots the production build, probes key routes
```

Requires Node.js `>= 22`. Without keys the app runs fully in memory and uses the rule-based explanation.

## 8. Code Map

| Folder                       | Responsibility                                                             | Entry file                                                     |
| ---------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `src/app/api/**`             | Route handlers: parse, authorize, call a service, shape the response       | [dashboard/route.ts](src/app/api/dashboard/route.ts)           |
| `src/lib/engine/**`          | Pure forecast, risk, expiry, transfer, procurement, timeline, policy       | [networkEngine.ts](src/lib/engine/networkEngine.ts)            |
| `src/lib/services/**`        | Role scoping, proposals, demo loader, AI facts, prompts, Gemini client     | [supplyService.ts](src/lib/services/supplyService.ts)          |
| `src/lib/data/**`            | Store contract with in-memory and Firestore Admin adapters                 | [store.ts](src/lib/data/store.ts)                              |
| `src/lib/auth/**`            | Signed session cookie, Firebase token check, `secureRoute`                 | [session.ts](src/lib/auth/session.ts)                          |
| `src/components/mediflow/**` | Accessible UI: network grid, five feature sections, demo panel, state hook | [MediFlowShell.tsx](src/components/mediflow/MediFlowShell.tsx) |
| `tests/**`                   | 27 Vitest files and a Playwright + axe spec                                | [mediflow.spec.ts](tests/e2e/mediflow.spec.ts)                 |

## 9. Technology and Google Services

Next.js 16 (App Router, `src/proxy.ts` nonce CSP), React 19, TypeScript 5 `strict`, Tailwind 4, Zod 4, Vitest 5, Playwright, ESLint 9, Prettier, knip.

- **Gemini (`@google/genai`)**: one structured call per action with a model fallback list ([geminiClient.ts](src/lib/services/geminiClient.ts), [aiService.ts](src/lib/services/aiService.ts)).
- **Firebase Auth and Cloud Firestore (`firebase`, `firebase-admin`)**: server-side `verifyIdToken` ([session.ts](src/lib/auth/session.ts)) and a Firestore Admin adapter ([firestoreStore.ts](src/lib/data/firestoreStore.ts)) with deny-all [firestore.rules](firestore.rules). Both are optional; the default run needs no credentials.

## 10. How Each Criterion Is Met

| Dimension         | Evidence                                     | Headline number                                                                                                |
| ----------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Code Quality      | [CODE_QUALITY.md](CODE_QUALITY.md)           | 93 source files, longest 239 lines, longest function 25, max complexity 10, 0 `any`, 0 clones, 0 lint warnings |
| Security          | [SECURITY.md](SECURITY.md)                   | Signed sessions, Zod on every input and AI output, nonce CSP, deny-all rules, rate limits                      |
| Efficiency        | [EFFICIENCY.md](EFFICIENCY.md)               | 1 AI call per action, SHA-256 keyed cache, lazy panels, inline SVG                                             |
| Testing           | [TESTING.md](TESTING.md)                     | 218 unit tests (96.28% lines, 89.94% branches), 10 E2E tests, smoke, CI                                        |
| Accessibility     | [ACCESSIBILITY.md](ACCESSIBILITY.md)         | WCAG 2.2 AA via axe: 0 violations at desktop, 320 px and Hindi                                                 |
| Problem Alignment | [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) | Every requirement quoted and mapped to a UI location, files and a test                                         |

Per-criterion files and commands: [SCORECARD.md](SCORECARD.md). Real command output: [test-results.txt](test-results.txt).

## 11. Test Results

Counts come from Vitest's own report (`npx vitest run --reporter=json`), Vitest 5.1.2 and Playwright 1.65.2. The full command output is in [test-results.txt](test-results.txt); what each suite checks in detail is in [TESTING.md](TESTING.md).

| Area                        | Test file                                                              | What it checks                                                                                                             | Tests   | Result                  |
| --------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------- |
| Engine and scenario         | [engineEdgeCases.test.ts](tests/engineEdgeCases.test.ts)               | Every risk-tier boundary, EWMA recency, FEFO order and actions, safety reserve, seed reproducibility                       | 31      | ✅ 31 / 31 passed       |
| Engine and scenario         | [engine.test.ts](tests/engine.test.ts)                                 | A/B/C forecast, expiry and surplus from the real engine                                                                    | 5       | ✅ 5 / 5 passed         |
| Engine and scenario         | [transferMatcher.test.ts](tests/transferMatcher.test.ts)               | All six transfer checks, each with a rejected candidate; ranking and FEFO batch choice                                     | 12      | ✅ 12 / 12 passed       |
| Engine and scenario         | [forwardRisk.test.ts](tests/forwardRisk.test.ts)                       | 14-day timeline, reorder point, demand-trend band, AI number check                                                         | 9       | ✅ 9 / 9 passed         |
| Engine and scenario         | [scenario.test.tsx](tests/scenario.test.tsx)                           | Exact A/B/C table and findings, five feature intros (EN and HI), procurement inputs                                        | 13      | ✅ 13 / 13 passed       |
| Engine and scenario         | [decisionPolicy.test.ts](tests/decisionPolicy.test.ts)                 | Role access and the rejected-repeat guard                                                                                  | 3       | ✅ 3 / 3 passed         |
| Features added in attempt 2 | [networkGrid.test.tsx](tests/networkGrid.test.tsx)                     | Network grid: seeded A/B/C units, every facility, icon and text risk, soonest lot                                          | 4       | ✅ 4 / 4 passed         |
| Features added in attempt 2 | [expiryWastage.test.tsx](tests/expiryWastage.test.tsx)                 | Avoidable wastage; B to A prevents 22 of 30 units; no double counting; card wording                                        | 9       | ✅ 9 / 9 passed         |
| Features added in attempt 2 | [forecastEvidence.test.tsx](tests/forecastEvidence.test.tsx)           | 30-day consumption chart and the 5 ÷ 1.2 = 4.2 days arithmetic                                                             | 3       | ✅ 3 / 3 passed         |
| Features added in attempt 2 | [approvalWorkflow.test.ts](tests/approvalWorkflow.test.ts)             | PROPOSED, APPROVED, REJECTED; pharmacist approve is 403; rejection reason required                                         | 5       | ✅ 5 / 5 passed         |
| API routes and security     | [routesSecurity.test.ts](tests/routesSecurity.test.ts)                 | 400/401/403/404/409/413/429 paths, generic 500, invalid or invented AI output                                              | 16      | ✅ 16 / 16 passed       |
| API routes and security     | [routes.test.ts](tests/routes.test.ts)                                 | Auth, role boundaries, approval moves stock, Firebase login and logout                                                     | 7       | ✅ 7 / 7 passed         |
| API routes and security     | [routesAi.test.ts](tests/routesAi.test.ts)                             | Rule-based fallback, Gemini model failover and hash-keyed cache                                                            | 2       | ✅ 2 / 2 passed         |
| API routes and security     | [bearerAuth.test.ts](tests/bearerAuth.test.ts)                         | Bearer-token sign-in, oversized body, store selection, cache expiry                                                        | 6       | ✅ 6 / 6 passed         |
| API routes and security     | [demoReset.test.ts](tests/demoReset.test.ts)                           | Demo reset: demo sessions only, seed restored, audit entry, rate limit                                                     | 5       | ✅ 5 / 5 passed         |
| API routes and security     | [session.test.ts](tests/session.test.ts)                               | Signed session tokens: tampering, expiry, secret rules                                                                     | 13      | ✅ 13 / 13 passed       |
| API routes and security     | [csp.test.ts](tests/csp.test.ts)                                       | Nonce CSP, framing and plugin blocks                                                                                       | 4       | ✅ 4 / 4 passed         |
| API routes and security     | [sanitize.test.ts](tests/sanitize.test.ts)                             | Prompt and note sanitising, rate limiter                                                                                   | 6       | ✅ 6 / 6 passed         |
| API routes and security     | [schemas.test.ts](tests/schemas.test.ts)                               | Zod schemas: valid, invalid and edge payloads                                                                              | 8       | ✅ 8 / 8 passed         |
| Data, AI and utilities      | [firestoreStore.test.ts](tests/firestoreStore.test.ts)                 | Firestore adapter: seed, version upgrade, reset after approval, batching, AI cache                                         | 8       | ✅ 8 / 8 passed         |
| Data, AI and utilities      | [aiPrompts.test.ts](tests/aiPrompts.test.ts)                           | Rule-based answer for every branch; prompt carries only engine facts                                                       | 6       | ✅ 6 / 6 passed         |
| Data, AI and utilities      | [utilities.test.ts](tests/utilities.test.ts)                           | Date maths, hashing, rounding, typed errors                                                                                | 5       | ✅ 5 / 5 passed         |
| UI and accessibility        | [components.test.tsx](tests/components.test.tsx)                       | Landmarks, aria-live regions, labelled controls                                                                            | 6       | ✅ 6 / 6 passed         |
| UI and accessibility        | [componentsInteraction.test.tsx](tests/componentsInteraction.test.tsx) | Icon-plus-text badges, language and motion toggles, tables                                                                 | 10      | ✅ 10 / 10 passed       |
| UI and accessibility        | [panelsInteraction.test.tsx](tests/panelsInteraction.test.tsx)         | Decision bar (reason before Reject), request form, explain console                                                         | 9       | ✅ 9 / 9 passed         |
| UI and accessibility        | [clientState.test.tsx](tests/clientState.test.tsx)                     | API client errors and the state hook                                                                                       | 10      | ✅ 10 / 10 passed       |
| UI and accessibility        | [languageOfParts.test.tsx](tests/languageOfParts.test.tsx)             | English-only parts marked lang="en" in the Hindi view                                                                      | 3       | ✅ 3 / 3 passed         |
| **Unit and API total**      | 27 files                                                               | `npm run test:coverage` (statements 95.16%, branches 89.94%, lines 96.28%)                                                 | **218** | ✅ **218 / 218 passed** |
| **End-to-end**              | [mediflow.spec.ts](tests/e2e/mediflow.spec.ts)                         | Playwright against the production build: A/B/C demo, grid, charts, approvals, axe WCAG 2.2 AA at desktop, 320 px and Hindi | **10**  | ✅ **10 / 10 passed**   |

Also run on every push by [CI](.github/workflows/ci.yml): lint (0 warnings), typecheck, Prettier, knip, production build and `npm audit` (0 vulnerabilities).

## 12. Honest Limits

- Gemini is mocked in the automated suite. The E2E run disables the key, so it exercises the rule-based path. A manual run with a real key returned a Gemini answer that passed the number check.
- Real Google sign-in and a real Firestore database are not exercised by tests: the token check is mocked and the Firestore adapter runs against an in-memory fake of the Admin API.
- Accessibility is machine-checked (axe, Testing Library); no human screen-reader audit was done. Both shipped languages (`en`, `hi`) are left-to-right; there is no RTL locale.
- The rate limiter and AI cache are per process.

## 13. License

[MIT](LICENSE)
