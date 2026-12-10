# MediFlow — AI Medicine Supply Intelligence

[![CI](https://github.com/chourasiavinit9-dev/mediflow-supply-intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/chourasiavinit9-dev/mediflow-supply-intelligence/actions/workflows/ci.yml)

**Live Demo:** https://mediflow-supply-intelligence.vercel.app

A hospital pharmacy runs out of an essential medicine while a nearby facility holds surplus stock that risks expiring unused. MediFlow predicts shortages using deterministic EWMA demand forecasting, detects FEFO expiry waste, recommends constraint-checked transfers, and uses Gemini to explain every decision.

**Disclaimer:** Simulated supply-chain data only. Decision support only — not medical advice. Human approver sign-off is required before any transfer or procurement.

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
| **Previous decisions**    | Rejected proposal with unchanged `stateHash`         | Prevents re-proposing rejected `(donor, recipient, medicine)` pair until stock/history changes                      | [supplyService.ts](src/lib/services/supplyService.ts)   |

## 3. How It Works

```text
90-Day Seeded History + Batches -> Forecast (EWMA + Weekday) + FEFO Expiry Engine
  -> Surplus & Constraint-Checked Transfer Matcher -> Procurement Planner (Transfer-First)
  -> Gemini 3.5 Explanation (or rule-based fallback) -> Authorised Approver -> Audit Log
```

## 4. Assumptions

- **Simulated data**: Deterministic Mulberry32 seed across 6 facilities (`FAC-A`..`FAC-F`) and 4 medicines (`MED-X`, `MED-Y`, `MED-Z`, `MED-W`) with 90 days of history; demo scenario seeds Facility A/B/C exact stock (`5/100/20`, `80/10/15`, `20/15/120`).
- **Forecast method**: EWMA (`alpha = 0.28`) modulated by weekday ratio (`weight = 0.35`, clamped `0.75..1.35`).
- **Safety-stock rule**: `10` days for essential medicines, `5` days for standard, plus `14` days donor hold horizon.
- **Transport model**: Point-to-point distance, transit hours, unit capacity, and cold-chain capability flags.

## 5. Google Services Used (and Setup)

- **Gemini (`@google/genai`)**: Structured explanation & 503 failover in [aiService.ts](src/lib/services/aiService.ts).
- **Firebase Auth & Cloud Firestore (`firebase`, `firebase-admin`, [firestore.rules](firestore.rules))**: Server-side `verifyIdToken` in [session.ts](src/lib/auth/session.ts) and Firestore Admin adapter in [firestoreStore.ts](src/lib/data/firestoreStore.ts); runs credential-free by default via [memoryStore.ts](src/lib/data/memoryStore.ts) and no-login demo roles.

```bash
npm install
cp .env.example .env.local   # optional: add GEMINI_API_KEY / Firebase keys
npm run dev                  # http://localhost:3000
npm run lint -- --max-warnings 0 && npm run typecheck && npm test && npm run test:e2e && npm run score
```

## 6. Code Map

| Folder                       | Responsibility                                                        | Entry File                                                     |
| ---------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------- |
| `src/app/api/**`             | Authenticated Next.js 16 route handlers                               | [route.ts](src/app/api/dashboard/route.ts)                     |
| `src/lib/engine/**`          | Pure forecast, stockout, expiry, transfer, procurement & policy logic | [transferMatcher.ts](src/lib/engine/transferMatcher.ts)        |
| `src/lib/services/**`        | RBAC orchestration, proposal transactions, Gemini AI wrapper          | [supplyService.ts](src/lib/services/supplyService.ts)          |
| `src/lib/data/**`            | Store abstraction (default in-memory + Firestore Admin)               | [store.ts](src/lib/data/store.ts)                              |
| `src/lib/auth/**`            | Signed `HttpOnly` demo sessions, `verifyIdToken`, `secureRoute`       | [session.ts](src/lib/auth/session.ts)                          |
| `src/components/mediflow/**` | Neo-bento accessible UI (`EN`/`हिन्दी`, live regions, inline SVG)      | [MediFlowShell.tsx](src/components/mediflow/MediFlowShell.tsx) |

## 7. How Each Criterion Is Met

| Dimension         | Evidence Document                            | Key Metric / Enforcement                                                     |
| ----------------- | -------------------------------------------- | ---------------------------------------------------------------------------- |
| Code Quality      | [CODE_QUALITY.md](CODE_QUALITY.md)           | `strict: true`, zero `any`, `--max-warnings 0`, `knip` clean                 |
| Security          | [SECURITY.md](SECURITY.md)                   | `server-only`, verified role sessions, Zod schemas, CSP, deny-all rules      |
| Efficiency        | [EFFICIENCY.md](EFFICIENCY.md)               | 1 AI call/action, FNV-1a hash cache, `next/dynamic`, inline SVG              |
| Testing           | [TESTING.md](TESTING.md)                     | Vitest + API + component + `@axe-core/playwright` + smoke + CI               |
| Accessibility     | [ACCESSIBILITY.md](ACCESSIBILITY.md)         | WCAG 2.2 AA (`axe` 0 violations), skip link, `aria-live`, `EN`/`हिन्दी`       |
| Problem Alignment | [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) | 100% requirement-to-file-to-test traceability + [SCORECARD.md](SCORECARD.md) |
