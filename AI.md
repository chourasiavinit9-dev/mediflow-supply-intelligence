# AI Decision Intelligence (`@google/genai`)

Implemented in [`aiService.ts`](src/lib/services/aiService.ts) and [`geminiClient.ts`](src/lib/services/geminiClient.ts) using a single structured Gemini call per user action.

## Model & Schema Contract

- **Model fallback order**: `['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash']` (automatically falls back on `503`, timeout, or malformed response).
- **Timeout**: `12,000 ms` enforced via `AbortController`.
- **Structured output**: Requests `application/json` constrained by `responseJsonSchema` and parsed through [`AiExplanationOutputSchema`](src/lib/schemas.ts) (`summary`, `whyShortage`, `affectedFacilities`, `recommendedActions`).
- **Prompt grounding**: Only deterministic engine figures (stock, EWMA demand, days of cover, expiry at-risk units, ranked candidate constraints) are passed to Gemini; the model never invents stock counts.

## Injection Controls, Caching & Failures

- **Input sanitization**: [`sanitizePromptInput`](src/lib/security/sanitize.ts) strips markup/script vectors and caps optional user questions at `400` chars; [`aiPrompts.ts`](src/lib/services/aiPrompts.ts) places the question in a JSON prompt as data, not as instructions.
- **Caching & stampede protection**: Keyed by a SHA-256 hash of `(medicineId, recipientFacilityId, focusQuestion, stateHash)` with `300,000 ms` TTL; concurrent identical requests coalesce via an in-flight promise map.
- **Failure behavior**: If `GEMINI_API_KEY` is unset or all models fail, MediFlow returns `source: 'rule-based'` (`model: 'deterministic-fallback'`) computed from engine numbers and never writes fallback text into the AI cache.
- **Verification**: Fallback, 503 failover, Zod rejection, one call per action, cache hit and invalidation, and prompt sanitising are tested in [tests/routes.test.ts](tests/routes.test.ts) and [tests/routesSecurity.test.ts](tests/routesSecurity.test.ts). The Gemini SDK is mocked; live calls are not part of the automated suite.
