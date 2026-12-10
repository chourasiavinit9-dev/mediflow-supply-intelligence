# AI Decision Intelligence (`@google/genai`)

Implemented in [`aiService.ts`](src/lib/services/aiService.ts) and [`geminiClient.ts`](src/lib/services/geminiClient.ts) using a single structured Gemini call per user action.

## Model & Schema Contract

- **Model fallback order**: `['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash']` (automatically falls back on `503`, timeout, or malformed response).
- **Timeout**: `12,000 ms` enforced via `AbortController`.
- **Structured output**: Requests `application/json` constrained by `responseJsonSchema` and parsed through [`AiExplanationOutputSchema`](src/lib/schemas.ts) (`summary`, `whyShortage`, `affectedFacilities`, `recommendedActions`, `expectedEffect`).
- **Prompt grounding**: [`aiFacts.ts`](src/lib/services/aiFacts.ts) builds one facts object from the engine snapshot (stock, daily demand and trend, days of cover, stockout date, lead time, reorder point, the open transfer, the procurement item, expiry risks). Only that object and the sanitised question are sent; the contract in [`aiPrompts.ts`](src/lib/services/aiPrompts.ts) asks for the three answers: why a shortage may occur, which facilities are affected, which action reduces the risk and its expected effect.
- **Number check**: [`aiGrounding.ts`](src/lib/services/aiGrounding.ts) rejects any Gemini answer that contains a number not present in the facts (whole-number and one-decimal roundings are allowed). A rejected answer moves to the next model and finally to the rule-based text, so an invented stock figure is never shown or cached.

## Injection Controls, Caching & Failures

- **Input sanitization**: [`sanitizePromptInput`](src/lib/security/sanitize.ts) strips markup/script vectors and caps optional user questions at `400` chars; [`aiPrompts.ts`](src/lib/services/aiPrompts.ts) places the question in a JSON prompt as data, not as instructions.
- **Caching & stampede protection**: Keyed by a SHA-256 hash of `(medicineId, recipientFacilityId, focusQuestion, stateHash)` with `300,000 ms` TTL; concurrent identical requests coalesce via an in-flight promise map.
- **Failure behavior**: If `GEMINI_API_KEY` is unset or all models fail, MediFlow returns `source: 'rule-based'` (shown as "Rule-based fallback"; Gemini answers are shown as "AI · Gemini (model)") (`model: 'deterministic-fallback'`) computed from engine numbers and never writes fallback text into the AI cache.
- **Verification**: Fallback, 503 failover, Zod rejection, one call per action, cache hit and invalidation, and prompt sanitising are tested in [tests/routes.test.ts](tests/routes.test.ts) and [tests/routesSecurity.test.ts](tests/routesSecurity.test.ts). An invented figure (`999`) is rejected and replaced by the rule-based text, and the three-question answer is checked against engine numbers, in [routesSecurity.test.ts](tests/routesSecurity.test.ts); the grounding function itself is unit tested in [forwardRisk.test.ts](tests/forwardRisk.test.ts). The Gemini SDK is mocked in the automated suite. One manual run with a real key (Facility A, Medicine X) returned a `Gemini` answer that passed the number check; that run is not repeatable in CI.
