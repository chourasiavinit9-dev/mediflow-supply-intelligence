# Security Architecture

## Identity & Access Control

- Every API route imports `server-only` and executes inside [`secureRoute`](src/lib/auth/session.ts).
- Actor identity and role come exclusively from HMAC-SHA256 signed `HttpOnly` session cookies ([session.ts](src/lib/auth/session.ts)) or server-verified Firebase ID tokens (`verifyIdToken(..., true)` with `email_verified` enforced). Request bodies never set `actorRole`, `userId`, or facility ownership.
- `PHARMACIST` sessions are scoped to their assigned facility; `SUPPLY_MANAGER` views all facilities and requests transfers; only `APPROVER` can decide proposals (`403 FORBIDDEN` otherwise).

## Input, AI Output, and Error Hygiene

- Every mutating endpoint validates inputs via centralized Zod v4 schemas in [schemas.ts](src/lib/schemas.ts).
- Prompt questions are cleaned via [`sanitizePromptInput`](src/lib/security/sanitize.ts) (strips `<script>`, `<iframe>`, `javascript:`, inline `on*` handlers, control chars, and caps at 400 chars).
- Gemini responses must pass [`AiExplanationOutputSchema`](src/lib/schemas.ts) before use or persistence.
- Error responses use typed [`AppError`](src/lib/errors.ts) codes and generic messages; `err.message` and stack traces stay server-side.

## Transport, Storage & Rate Limits

- [next.config.ts](next.config.ts) sets `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and restrictive `Permissions-Policy`.
- [rateLimit.ts](src/lib/security/rateLimit.ts) applies sliding-window throttling to auth (`20/min`) and AI (`12/min`) endpoints (per-instance in-memory).
- [firestore.rules](firestore.rules) enforces `allow read, write: if false;` across all documents; server writes go through Firebase Admin SDK with append-only `audit_logs`.
- Secrets are loaded solely from env vars (see [.env.example](.env.example)); `npm audit --audit-level=high` runs in CI.
