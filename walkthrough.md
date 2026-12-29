# Vesper AI Workspace — Verification & Security Walkthrough

# Security Summary

Following the report of an exposed API key on GitHub and a full-stack security audit of the Vesper workspace (`server.ts`, authentication, cookies, CORS, CSRF, WebSockets, iframe preview sandboxing, dynamic script evaluation, SSRF boundaries, environment templates, CI/CD, and npm dependencies), all identified codebase vulnerabilities have been remediated and verified. Because the exposed secret previously lived in GitHub commit history and `/app/applet` does not contain a local `.git` history on disk, external secret rotation and git history purging remain required follow-up actions for the repository owner.

### Issues Resolved

| Severity | Finding | Resolution | Status |
| :--- | :--- | :--- | :--- |
| Critical | Previously exposed API key in GitHub repository / commit history | Removed placeholder tokens (`MY_GEMINI_API_KEY`, `MY_APP_URL`) from `.env.example` and `src/utils/deploymentExport.ts`, hardened `.gitignore` (`dev-dist/`, `*.pem`, `*.key`, `*service-account*.json`, `*.sqlite*`), and added a CI secret-hygiene check (`.github/workflows/ci.yml`). **Owner must still revoke/rotate the exposed key in Google AI Studio / Google Cloud Console, restrict the public Firebase Web key (`firebase-applet-config.json`) to HTTP referrers + Identity/Firestore APIs only, and purge git history (`git filter-repo` or BFG).** | Needs Follow-Up |
| High | Session HMAC tokens persisted in browser `localStorage` | Removed `TOKEN_STORAGE_KEY` (`kestrel_auth_token`) from `src/App.tsx`; migrated session restoration across page reloads to server-set `HttpOnly` `vesper_session` cookies via `/api/state` (`credentials: 'include'`); added `Partitioned` cookie attribute for HTTPS iframe support (`server.ts`), added `setSessionCookie` to `/api/auth/redeem-admin-code`, updated `wsClient.ts` to rely on `HttpOnly` cookie handshake, and prevented `offlineRuntime.ts` from persisting dotted signed tokens in `localStorage`. | Fixed |
| High | Generated website preview iframe combined `allow-scripts` and `allow-same-origin` | Removed `allow-same-origin` from `<iframe sandbox="allow-scripts allow-forms allow-modals">` in `src/components/WebsitePreviewPane.tsx` so previewed pages run inside an isolated opaque origin without access to the parent DOM, storage, or API credentials; added an isolated in-memory `localStorage`/`sessionStorage` shim inside the preview srcDoc memo so interactive templates work normally inside the opaque sandbox. | Fixed |
| High | Wildcard `*.run.app` CORS with credentials and missing CSRF guard on cookie-authenticated mutations | Replaced arbitrary `*.run.app` matching with strict origin verification against `localhost`, `configuredOrigins`, and the exact request host (`x-forwarded-host` / `host`) in `server.ts`; added CSRF checks rejecting untrusted `Origin`/`Referer` headers and requiring trusted origin or `X-Requested-With: XMLHttpRequest` (sent automatically by `src/utils/kestrelApi.ts`) on mutating `/api/*` cookie requests. | Fixed |
| High | WebSocket `/ws` upgrades lacked origin enforcement and unauthenticated connection timeout | Added `isAllowedWsOrigin(req)` in `server/wsServer.ts` rejecting unauthorized cross-origin upgrades with close code `4003`, enforced a `5s` unauthenticated handshake timeout (`4001`), and preserved `HttpOnly` cookie upgrade authentication. | Fixed |
| High | Host JavaScript syntax check used `new Function(...)` and CSP allowed `'unsafe-eval'` | Replaced `new Function` in `src/utils/codeFormatter.ts` with a pure balanced delimiter/string/comment scanner (`hasBalancedJsSyntax`) and removed `'unsafe-eval'` from `Content-Security-Policy` `script-src` in `server.ts`; added `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Permissions-Policy`, and `X-DNS-Prefetch-Control: off`. | Fixed |
| Medium | Stripe return origin reflection & SSRF gaps in model router | Tightened `resolveAppOrigin()` in `server/stripeBilling.ts` so untrusted `Origin` headers are never echoed back into Checkout/Portal return URLs; enforced `isPrivateOrUnsafeHost` + DNS-rebinding `assertPublicDnsResolution` checks, cloud metadata IP/hostname blocks (`169.254.*`, `metadata.google.internal`, `metadata`), and `redirect: 'error'` on external/Ollama model requests in `server/modelRouterService.ts`. | Fixed |
| Medium | Unauthenticated `/api/health/database` schema/row-count disclosure, verbose 500 errors, and rate-limit gaps | Restricted `/api/health/database` with `requireAdmin`, trimmed public `/api/health` to `{ status, timestamp, uptimeSeconds }`, scrubbed raw `status >= 500` error text to `'Internal server error.'`, and extended `authLimiter` / `modelTestLimiter` across `/api/auth/admin-claim`, `/api/auth/redeem-admin-code`, `/api/auth/request-admin-access`, `/api/auth/guest`, `/api/auth/firebase`, `/api/stripe/create-checkout-session`, and `/api/evaluations/benchmarks/run`. | Fixed |
| High (Dep) | Unused `xlsx@0.18.5` dependency carrying unpatched Prototype Pollution & ReDoS advisories | Removed `xlsx` from `package.json` and regenerated `bun.lock` (`bun audit` dropped from `8` advisories / `3 high` down to `6` transitive tooling advisories / `1 high` in `@grpc/grpc-js` under Firebase SDKs). | Fixed |

### Safeguards Verified

| Layer | Control | Verification Outcome |
| :--- | :--- | :--- |
| Payment Handling | In-memory Luhn/expiry/CVV validation (`server/billingValidation.ts`) and Stripe Checkout/Webhook verification (`server/stripeBilling.ts`) | Verified raw PAN/CVV values are never stored or returned; webhook signatures use `express.raw()` + `constructEvent` + idempotency ledger. |
| Secrets Vault & Encryption | Server-side AES-256-GCM credential vault (`server/cryptoVault.ts`) and `scrypt` password hashing (`server/auth.ts`) | Verified ciphertext envelopes (`v1:`) never expose plaintext secrets and legacy API keys remain masked on read. |
| Content & Prompt Boundaries | SVG sanitization (`server/imageGenerator.ts`), `<retrieved_document_chunk trust="untrusted_data">` fencing (`server/systemPrompt.ts`), and path confinement (`server/fileStorage.ts`) | Verified script/event stripping in generated SVGs and basename confinement inside `data/uploads`. |
| Code Sandbox & Role Gates | Fail-closed `code_sandbox`, admin-gated `db_inspect` (`server/toolExecutor.ts`), and server-authoritative quota locks (`5-hour` rolling windows) | Verified `403` / `429` enforcement for unauthorized or over-quota requests. |

## PoC Verification

- **Open Redirect & Cross-Origin Forgery Prevention (`server/security.test.ts`, `server.ts`, `server/wsServer.ts`)**:
  - Invoking `resolveAppOrigin` with spoofed `originHeader: 'https://evil-phish.example.net'` ignores the attacker origin and falls back to the configured `APP_URL` origin instead of reflecting the untrusted domain into Stripe Checkout/Portal redirect URLs.
  - Invoking `isAllowedWsOrigin` with cross-origin WebSocket headers (`https://evil.run.app`, `https://attacker.com`) returns `false` (closing socket with `4003`), while same-host and local origins return `true`.
  - Unauthenticated or cross-origin mutating requests to `/api/*` with spoofed `Origin` headers or missing `Origin`/`Referer`/`X-Requested-With` checks when cookie-authenticated are rejected with HTTP `403`.
- **Zero Session Tokens in `localStorage` & Isolated Website Preview (`src/App.tsx`, `src/offline/offlineRuntime.ts`, `src/components/WebsitePreviewPane.tsx`)**:
  - Passing an HMAC-signed dotted session token into `syncSnapshotToOfflineCache()` writes only a non-secret `offline-cache-<userId>` cache alias in storage and never persists the signed token itself (`server/security.test.ts`).
  - Website preview iframes omit `allow-same-origin` (`sandbox="allow-scripts allow-forms allow-modals"`), preventing inline scripts inside generated HTML from accessing parent cookies, DOM, or `localStorage`, while the injected in-memory storage shim preserves interactive preview widgets cleanly without `'unsafe-eval'` in CSP or `new Function` in `codeFormatter.ts`.
- **SSRF & Metadata Blocking (`server/modelRouterService.ts`, `server/websiteAuditor.ts`, `server/security.test.ts`)**:
  - Setting `OLLAMA_BASE_URL` to `http://169.254.169.254/latest/meta-data` causes `callProviderCompletion` to reject immediately before issuing any outbound fetch (`Unsafe OLLAMA_BASE_URL metadata host rejected`), and all outbound OpenAI/Anthropic/Groq/OpenRouter requests resolve DNS via `assertPublicDnsResolution` prior to connecting.
- **Deterministic & Integration Test Suite (`npx --yes tsx --test`)**:
  - Executed `npx --yes tsx --test server/*.test.ts server/core/*.test.ts src/offline/*.test.ts src/utils/*.test.ts` across all unit, security, offline, billing, website builder, and auth suites.
- **Static Analysis, Build & Dependency Hygiene**:
  - Executed `npx --yes bun audit` confirming removal of `xlsx` high-severity advisories, alongside TypeScript type checking (`tsc --noEmit`) and production bundle build (`npm run build`).
- **Live Browser End-to-End Verification (`playwright-cli` on `http://localhost:3000`)**:
  - Verified live guest workspace launch, verified `window.localStorage` holds zero `kestrel_auth_token` or signed HMAC session tokens, verified page reload persists the session cleanly via the `HttpOnly` `vesper_session` cookie, and verified chat + sandboxed website preview generation render cleanly with zero browser console or CSP errors.

---

# Enterprise-Grade AI Backend Architecture & Operations Guide

## Architectural Components

1. **Multi-Model AI Infrastructure (`server/modelRouterService.ts`)**:
   - Provider adapters for Google Gemini, OpenAI, Anthropic Claude, Groq, OpenRouter, Ollama, and Kestrel-Native.
   - Intelligent task-aware model routing based on complexity (coding, architecture, research, evaluation, simple chat).
   - Real-time token usage and cost estimation per model based on published rates.
   - Model capability matrix (`contextWindow`, `maxOutputTokens`, `supportsStreaming`, `supportsToolCalling`, `supportsVision`, `supportsStructuredOutput`).
   - Automated provider fallback cascade on transient errors, rate limits, or timeouts.

2. **Enterprise Caching Layer (`server/cache/cacheService.ts`)**:
   - Multi-tier cache supporting Redis via `REDIS_URL` or `REDIS_HOST` with in-memory TTL/LRU fallback.
   - Strict tenant isolation using namespaced keys (`u:<userId>:<key>`).
   - Atomic `getOrSet` pattern preventing thundering herd cache misses.
   - Periodic background expired key eviction and circuit breaker fault tolerance.

3. **Background Job Queue (`server/queue/jobQueue.ts`)**:
   - Asynchronous priority dispatching (`critical`, `high`, `normal`, `low`).
   - Exponential retry backoff with dead-letter queue tracking.
   - Idempotent job deduplication by key.
   - Non-blocking execution for long-running document chunking and vector indexing.

4. **Document Ingestion & Semantic RAG Pipeline (`server/knowledge/documentPipeline.ts`)**:
   - Text extraction, sanitization, and heading-aware semantic chunking for markdown, text, CSV, and JSON documents.
   - Vector embedding generation using Gemini `text-embedding-004`.
   - Hybrid semantic cosine similarity and lexical keyword retrieval.
   - Strict user ownership filtering and source attribution citations.

5. **Public Developer API Gateway v1 (`server/v1/apiRouter.ts`)**:
   - Mounted at `/api/v1/`.
   - `POST /api/v1/chat/completions`: OpenAI-compatible request/response and Server-Sent Events (SSE) streaming.
   - `GET /api/v1/models`: Model discovery and capability metadata.
   - `POST /api/v1/embeddings`: Vector embeddings endpoint.
   - `POST /api/v1/files`: Document upload and RAG indexing.
   - `GET /api/v1/conversations`: Conversation management and history.
   - `GET /api/v1/usage`: Detailed quota and token analytics.
   - `GET /api/v1/health`: Production readiness and liveness health checks.
   - `GET /api/v1/account`: User profile and subscription tier status.
   - `GET /api/v1/openapi.json`: Complete OpenAPI 3.0.3 specification.

## Implementation & Acceptance Status

| Component | Status | Verification Evidence |
| :--- | :--- | :--- |
| Multi-Model AI Routing | **TESTED** | `server/enterpriseBackend.test.ts` (routing, cost calculation, capability verification) |
| Multi-Tier Caching | **TESTED** | `server/enterpriseBackend.test.ts` (TTL, getOrSet, tenant isolation) |
| Background Job Queue | **TESTED** | `server/enterpriseBackend.test.ts` (priority dispatch, retry backoff, dead-letter) |
| Document RAG Pipeline | **TESTED** | `server/enterpriseBackend.test.ts` (cleaning, chunking, retrieval scoring) |
| Public Developer API | **TESTED** | `server/enterpriseBackend.test.ts` (v1 routes, OpenAPI 3.0.3 schema, health) |
| PostgreSQL Durability | **PRODUCTION-CONFIGURED** | `pingPostgres()` connection pool with TCP keepAlive and idle disconnect protection |
| Firebase Authentication | **PRODUCTION-CONFIGURED** | Client-side Google auth with secure server-side session token issuance |
| Stripe Billing Engine | **TESTED** | Webhook verification, token usage ledger, and checkout session routing |

## Deployment & Rollback Procedures

- **Deployment**:
  1. Set environment variables in Cloud Run / container environment per `.env.example`.
  2. Verify database connectivity: `GET /api/v1/health`.
  3. Start the application with `npm start` (which executes `tsx server.ts`).
- **Rollback**:
  1. The database uses additive migrations; schema downgrades do not drop user tables.
  2. In the event of a deployment failure, revert to the previous container image tag. SQLite local caches and persistent PostgreSQL records remain intact.
