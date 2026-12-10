# Efficiency & Resource Discipline

## AI & Caching Strategy ([aiService.ts](src/lib/services/aiService.ts))

- **Single AI call per user action**: One structured JSON request (`responseMimeType: 'application/json'`) covers summary, why a shortage may occur, affected facilities, recommended actions and expected effect. A Gemini answer that fails the number check falls to the next model, then to the rule-based text; the number check is local and makes no extra call.
- **Content-hash cache**: Explanations are cached by SHA-256 hash of `(medicineId, recipientFacilityId, focusQuestion, stateHash)` for `300,000 ms` (`5 min`) in [memoryStore.ts](src/lib/data/memoryStore.ts) (per-instance) or Firestore `ai_cache` when configured. Fallback `rule-based` responses are never cached.
- **Stampede protection & timeouts**: Concurrent identical requests share one in-flight promise (`coalesceInflight`), and each Gemini call enforces a `12,000 ms` `AbortController` timeout.

## Data Access & Bundle Footprint

- **Zero N+1 queries & zero polling**: [networkEngine.ts](src/lib/engine/networkEngine.ts) computes all facility-medicine forecasts, FEFO assessments, and transfer proposals in one dataset pass; UI refreshes only on explicit user actions.
- **Lazy-loaded UI panels ([MediFlowShell.tsx](src/components/mediflow/MediFlowShell.tsx))**: `RiskHeatmapPanel` (risk mix SVG, alerts, 14-day timeline) and `ProposalsPanel` load asynchronously via `next/dynamic` in [FeatureSections.tsx](src/components/mediflow/FeatureSections.tsx); charts are inline SVG or accessible tables, with no charting library.
- **Measured production build (`.next/static/chunks/`)**: `869,069` bytes (about `849 KiB`, uncompressed) of emitted client JS across `10` chunks (`next build` with Next.js 16 Turbopack). The four largest chunks account for `798,771` bytes; the heatmap and proposals panels are lazy-loaded. The largest chunk (`273,536` bytes) also carries Zod, which the browser uses to validate API responses ([apiClient.ts](src/components/mediflow/apiClient.ts)) instead of casting them. Gzipped, all emitted chunks total about `260,706` bytes (all chunks concatenated, `gzip -9`).
- **Known limit**: Default in-memory cache and rate limiter are per-process; enable Firebase Admin credentials for cross-instance Firestore `ai_cache` sharing.
