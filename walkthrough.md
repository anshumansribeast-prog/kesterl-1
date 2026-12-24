# Vesper AI Workspace — Verification & Security Walkthrough

# Security Summary

1. **Payment Tokenization & Non-Storage of Sensitive Cardholder Data (PCI-DSS Hygiene)**:
   - Raw Primary Account Numbers (PAN) and CVV security codes are validated in memory (`server/billingValidation.ts` — `isValidLuhn`, `validateExpiry`, `sanitizeAndTokenizePaymentMethod`, `isValidUpiId`) and **never persisted** to SQLite, server logs, or client state.
   - Only non-sensitive tokenized metadata (`id`, `type`, masked `label`, `brand`, `last4`, `expiryMonth`, `expiryYear`, `holderName`, `upiId`, `walletProvider`, `isDefault`, `createdAt`) is written to `payment_methods` and returned over `/api/billing/payment-methods*`.
   - Paid plan checkout (`POST /api/subscription/checkout`) rejects Free-to-Pro/Max upgrades unless explicit confirmation and a valid saved/validated payment method ID are provided.

2. **Server-Side Free Tier Quotas & Entitlement Enforcement**:
   - Quota accounting (`15` messages/day and `2` images/day on Free) and premium capability locks (`Deep Think` reasoning, `16:9`/`9:16`/`4:3`/`3:4` aspect ratios, `2K HD` export) are enforced authoritatively on the backend (`server.ts`, `server/store.ts`, `server/billingValidation.ts`) returning HTTP `429` (`FREE_LIMIT_REACHED`) and HTTP `403` (`PLAN_UPGRADE_REQUIRED`), mirrored cleanly in `src/offline/offlineRuntime.ts`.

3. **SVG Artwork Sanitization & Prompt-Injection / SSRF Protections**:
   - Generated SVG compositions from `server/imageGenerator.ts` pass through `sanitizeSvgArtwork()`, which strips `<?xml?>`, `<!DOCTYPE>`, `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<style>`, inline `on*` event attributes, and `javascript:`/`http(s)://` links, and encodes SVGs safely as `data:image/svg+xml;base64,...` URIs rendered inside `<img>` tags rather than unescaped inline HTML.
   - Retrieved web/document context blocks are fenced inside `<retrieved_document_chunk trust="untrusted_data">` boundaries (`server/systemPrompt.ts`), and website auditing blocks loopback, RFC-1918 private, and link-local metadata IP ranges (`server/websiteAuditor.ts`).

4. **Dependency Audit (`bun audit`)**:
   - Executed `bun audit` (`bun audit v1.4.5`): reported `8` advisories (`3 high`, `4 moderate`, `1 low`) across `@grpc/grpc-js` (transitive under `firebase` / `firebase-admin`), `esbuild` (`vite` / `tsx` / `drizzle-kit` dev tooling), `glob` / `minimatch` (`eslint` / `vite-plugin-pwa` build/lint tooling), and `xlsx` (`0.18.5`). No raw API secrets or user credentials are hardcoded in source files or `.env.example`.

## PoC Verification

- **Deterministic & Integration Test Suite (`npx --yes tsx --test`)**:
  - Verified routing (`src/utils/routes.test.ts` — `/` & legacy `/knowledge` redirect cleanly to `/chat`).
  - Verified payment validation, Luhn/expiry/CVV rejection, zero raw PAN/CVV serialization, UPI/Wallet validation, and Free/Pro/Max entitlement gating (`server/billingValidation.test.ts`).
  - Verified SVG XSS sanitization, multi-aspect (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`) vector generation, and prompt-directed scene/color/weather differentiation across diverse prompts (`red sports car in rainy Tokyo`, `minimalist desert observatory`, `pink lotus flower`, `black cat under moonlight`, `steaming coffee mug`, `geometric abstract`) (`server/imageGenerator.test.ts`).
  - Verified deterministic greeting-prefixed math evaluation (`sqrt(144) = 12`), backend SQLite API integration, conversation flow, website builder, auditor SSRF checks, offline runtime fallback, and admin/user auth isolation.
- **Static Analysis & Production Compilation**:
  - `npx tsc --noEmit` (`lint_applet`) and `npm run build` (`compile_applet`) pass with `0` errors.
- **Live Browser End-to-End & Visual Audit (`playwright-cli` on `http://localhost:3000`)**:
  - Desktop (`1440x900`, dark & light modes) & Mobile (`390x844`, `NO_OVERFLOW 390/390`):
    - Verified Vesper branding & Claude warm palette (`#FAF9F5`/`#F3F1EA` light, `#1A1917`/`#21201D` dark, terracotta `#D97757`), zero Knowledge Center links/routes, and `$0 Free / $9 Pro / $24 Max` pricing tiers.
    - Verified Guest Launch -> `/chat`, single-line sidebar daily quota meter (`15/15 msgs · 2/2 imgs`), greeting-prefixed math (`Hello Vesper, what is the square root of 144?` -> `sqrt(144) = 12`), inline Image Studio generating distinct prompt-directed scenes (crimson sports car in rainy Tokyo at `16:9`, desert observatory under masked crescent moon at `1:1`, pink lotus flower in morning garden at `1:1`) with zoom lightbox, PNG/SVG export, and zero console errors.
    - Verified Image Studio live Interactions API model rotation (`gemini-helium`, `gemini-3.5-flash-lite`, `gemini-4-hydrogen`) with `7.5s` attempt / `10s` total budget and timeout cooldown so congested API responses fall back quickly to the shared 21-scene `src/utils/vectorArtComposer.ts` engine.
    - Verified Plans & Billing modal: Monthly/Annual cycle toggle, adding a valid Visa card (`Visa •••• 4242 (12/29)` tokenized with zero raw PAN/CVV), upgrading to Pro (`$9/mo`), billing receipt rendering, and instant unlock of `Deep Think`, `PNG (2K HD)`, and wide aspect ratios.

