# Security Architecture

## Identity & Access Control

- Every API route imports `server-only` and executes inside [`secureRoute`](src/lib/auth/session.ts); cookies are signed in [`sessionToken.ts`](src/lib/auth/sessionToken.ts).
- `/api/demo/reset` ([route](src/app/api/demo/reset/route.ts), [service](src/lib/services/demoService.ts)) resets seeded data and is refused (`403`) for any actor whose `authSource` is not `demo`; it never touches Firestore. Covered by [demoReset.test.ts](tests/demoReset.test.ts).
- Actor identity and role come exclusively from HMAC-SHA256 signed `HttpOnly` session cookies ([session.ts](src/lib/auth/session.ts)) or server-verified Firebase ID tokens (`verifyIdToken(..., true)` with `email_verified` enforced). Request bodies never set `actorRole`, `userId`, or facility ownership.
- `PHARMACIST` sessions are scoped to their assigned facility; `SUPPLY_MANAGER` views all facilities and requests transfers; only `APPROVER` can decide proposals (`403 FORBIDDEN` otherwise).

## Input, AI Output, and Error Hygiene

- Every mutating endpoint validates inputs via centralized Zod v4 schemas in [schemas.ts](src/lib/schemas.ts).
- Prompt questions are cleaned via [`sanitizePromptInput`](src/lib/security/sanitize.ts) (strips `<script>`, `<iframe>`, `javascript:`, inline `on*` handlers, control chars, and caps at 400 chars).
- Gemini responses must pass [`AiExplanationOutputSchema`](src/lib/schemas.ts) and the number check in [`aiGrounding.ts`](src/lib/services/aiGrounding.ts) before use or persistence.
- Error responses use typed [`AppError`](src/lib/errors.ts) codes and generic messages; `err.message` and stack traces stay server-side.

## Transport, Storage & Rate Limits

- [proxy.ts](src/proxy.ts) generates a fresh nonce per request and applies the CSP built in [csp.ts](src/lib/security/csp.ts): `script-src 'self' 'nonce-…' 'strict-dynamic'` (no `unsafe-inline` for scripts; `unsafe-eval` only in development), `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`. Styles still allow `'unsafe-inline'` because Next.js and Tailwind emit inline style attributes.
- [next.config.ts](next.config.ts) sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and restrictive `Permissions-Policy`.
- [rateLimit.ts](src/lib/security/rateLimit.ts) applies sliding-window throttling to auth (`20/min`) and AI (`12/min`) endpoints (per-instance in-memory).
- [firestore.rules](firestore.rules) enforces `allow read, write: if false;` across all documents; server writes go through Firebase Admin SDK with append-only `audit_logs`.
- Session tokens are signed with `MEDIFLOW_SESSION_SECRET` (minimum 32 characters). If it is unset or shorter, a random per-process key is used, so no constant secret exists in the source and sessions reset on restart. The decoded payload is re-validated with Zod and checked for expiry.
- Request bodies are read as a stream and cancelled past `64 KB` (`413 PAYLOAD_TOO_LARGE`), so a missing or false `Content-Length` cannot bypass the cap. The proposal id path parameter is validated with `ProposalIdSchema` before use.
- Secrets are loaded solely from env vars (see [.env.example](.env.example)); `npm audit --audit-level=high` runs in CI. `npm audit` reports 0 vulnerabilities at any level: an `overrides` entry in [package.json](package.json) lifts the `uuid` used by `firebase-admin`'s Google Cloud libraries to `^11.1.1` (a moderate advisory, GHSA-w5hq-g745-h8pq).
- Records read back from Firestore are parsed with Zod ([storedRecordSchemas.ts](src/lib/data/storedRecordSchemas.ts)); its enum lists are typed as complete maps of the TypeScript unions, so a new check code or status that the schema misses fails to compile.

## Known Limits

- `/api/auth/demo` is intentionally open so a reviewer can try each role without signing in; any visitor can pick `APPROVER`. It is rate-limited and meant for the simulated-data demo only. A real deployment would disable it and rely on `/api/auth/firebase` with a role claim.
- `/api/demo/reset` is available to every demo session (any role) and restores the shared simulated stock and proposals for every visitor, including in Firestore on the live deployment, so one reviewer's reset can undo another's approval. It is rate-limited, never runs for real accounts, and never deletes audit entries. Firestore also replaces demo records automatically when the seed version in [firestoreSeed.ts](src/lib/data/firestoreSeed.ts) changes.
- The rate limiter and AI cache are per instance (in-memory); behind several instances the limits apply per instance.
- Covered by tests: [session.test.ts](tests/session.test.ts), [csp.test.ts](tests/csp.test.ts), [sanitize.test.ts](tests/sanitize.test.ts), [routesSecurity.test.ts](tests/routesSecurity.test.ts). Not verified here: a live Firebase sign-in and a header scan of a deployed URL.
