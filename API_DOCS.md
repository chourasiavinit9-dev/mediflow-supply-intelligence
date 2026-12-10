# API Documentation

All API routes import `server-only`, validate payloads with [schemas.ts](src/lib/schemas.ts), enforce body size limits (`64 KB`), and return typed error codes (`UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `RATE_LIMITED`, `CONFLICT`, `NOT_FOUND`, `INTERNAL_ERROR`) without exposing `err.message`.

| Route                 | Method  | Auth & Policy                                                                  | Request Schema                  | Responses                                             |
| --------------------- | ------- | ------------------------------------------------------------------------------ | ------------------------------- | ----------------------------------------------------- |
| `/api/auth/demo`      | `POST`  | Public (rate-limited `20/min`); sets signed `HttpOnly` cookie                  | `DemoSessionRequestSchema`      | `200 { actor }`, `400`, `429`                         |
| `/api/auth/firebase`  | `POST`  | Verifies Firebase ID token (`verifyIdToken`, `email_verified`)                 | `FirebaseLoginRequestSchema`    | `200 { actor }`, `400`, `401`, `429`                  |
| `/api/auth/logout`    | `POST`  | Public; clears session cookie                                                  | —                               | `200 { ok: true }`                                    |
| `/api/dashboard`      | `GET`   | Verified session required; scopes `PHARMACIST` to assigned facility            | —                               | `200 { snapshot }`, `401`                             |
| `/api/proposals`      | `POST`  | Verified `PHARMACIST` or `SUPPLY_MANAGER`; checks constraints & rejection hash | `ProposalCreateRequestSchema`   | `201 { proposal }`, `400`, `401`, `403`, `409`        |
| `/api/proposals/[id]` | `PATCH` | Verified `APPROVER` only; transfers batch stock on `APPROVED`, logs audit      | `ProposalDecisionRequestSchema` | `200 { proposal }`, `400`, `401`, `403`, `404`, `409` |
| `/api/explain`        | `POST`  | Verified session + rate limit (`12/min`); single Gemini call or rule fallback  | `AiExplainRequestSchema`        | `200 { explanation }`, `400`, `401`, `404`, `429`     |
