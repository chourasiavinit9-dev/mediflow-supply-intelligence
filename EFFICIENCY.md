# Efficiency & Resource Discipline

## AI & Caching Strategy ([aiService.ts](src/lib/services/aiService.ts))

- **Single AI call per user action**: One structured JSON request (`responseMimeType: 'application/json'`) covers summary, root cause, affected facilities, and recommended actions.
- **Content-hash cache**: Explanations are cached by deterministic `fnv1a32` hash of `(medicineId, recipientFacilityId, focusQuestion, stateHash)` for `300,000 ms` (`5 min`) in [memoryStore.ts](src/lib/data/memoryStore.ts) (per-instance) or Firestore `ai_cache` when configured. Fallback `rule-based` responses are never cached.
- **Stampede protection & timeouts**: Concurrent identical requests share one in-flight promise (`coalesceInflight`), and each Gemini call enforces a `12,000 ms` `AbortController` timeout.

## Data Access & Bundle Footprint

- **Zero N+1 queries & zero polling**: [engineRunner.ts](src/lib/services/engineRunner.ts) computes all facility-medicine forecasts, FEFO assessments, and transfer proposals in one dataset pass; UI refreshes only on explicit user actions.
- **Lazy-loaded UI panels ([MediFlowShell.tsx](src/components/mediflow/MediFlowShell.tsx))**: `RiskHeatmapPanel` and `ProposalsPanel` load asynchronously via `next/dynamic`; risk summary charts use inline SVG instead of heavy charting libraries.
- **Measured production build (`.next/static/chunks/`)**: `720.8 KB` total emitted client JS across `10` split chunks (`next build` with Next.js 16 Turbopack).
- **Known limit**: Default in-memory cache and rate limiter are per-process; enable Firebase Admin credentials for cross-instance Firestore `ai_cache` sharing.
