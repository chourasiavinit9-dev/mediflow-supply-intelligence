# MediFlow Architecture

MediFlow enforces strict separation across four layers on Next.js 16 (App Router) and TypeScript 5 (`strict: true`).

## Layer Map

1. **Route Layer (`src/app/api/**`)**: Imports `server-only`, runs [`secureRoute`](src/lib/auth/session.ts), parses JSON with Zod schemas from [schemas.ts](src/lib/schemas.ts), and returns typed JSON without internal error details.
2. **Service Layer (`src/lib/services/**`)**: [`supplyService.ts`](src/lib/services/supplyService.ts) orchestrates engine computation, RBAC checks, inventory batch updates, and audit logs; [`aiService.ts`](src/lib/services/aiService.ts) wraps Gemini reasoning, caching, coalescing, and fallback.
3. **Engine Layer (`src/lib/engine/**`)**: Pure, side-effect-free TypeScript functions for EWMA demand forecasting, stockout risk, FEFO expiry, surplus sizing, transfer matching, procurement planning, and decision policy.
4. **Data Layer (`src/lib/data/**`)**: [`store.ts`](src/lib/data/store.ts) selects [`firestoreStore.ts`](src/lib/data/firestoreStore.ts) when Firebase Admin credentials exist, or [`memoryStore.ts`](src/lib/data/memoryStore.ts) by default.

## Data, Auth, and AI Flow

```text
Browser UI -> secureRoute (Cookie / Firebase verifyIdToken)
           -> Service Layer (RBAC + State Hash)
           -> Pure Engine (EWMA + FEFO + Constraints)
           -> Store (Memory or Firestore Admin) + Gemini 3.5 (or rule-based fallback)
```

## Key Design Decisions & Failure Modes

- **Deterministic numbers, AI explanation only**: AI never computes stock quantities or alters constraints.
- **Honest failure mode**: When `GEMINI_API_KEY` is missing or all Gemini models fail (`503`/timeout/invalid JSON), MediFlow returns a deterministic `rule-based` explanation and never caches synthetic AI text.
- **Separation of duties**: Only verified `APPROVER` sessions can approve or reject transfers; `PHARMACIST` and `SUPPLY_MANAGER` cannot self-approve.
