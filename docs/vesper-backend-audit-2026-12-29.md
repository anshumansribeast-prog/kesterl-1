# Vesper backend audit — initial pass

Date: 2026-12-29
Branch: `vesper/backend-foundation`
Base: `main`

## Scope and evidence

This is an initial source inspection, not a complete repository audit. The following files were inspected on the branch: `package.json`, `server.ts`, `server/chatOrchestrator.ts`, `server/gemini.ts`, `src/db/postgresRepo.ts`, `vite.config.ts`, `tsconfig.json`, and `.env.example`.

No production data, credentials, or environment values were accessed.

## Existing implementation found

- The project is a TypeScript/Node.js application using Express and Vite.
- The main backend entry point is the root `server.ts`.
- The current backend already has session authentication, role checks, cookie handling, CORS/CSRF checks, security headers, route-specific rate limiters, health/readiness endpoints, Stripe webhook handling, and a central chat orchestrator.
- Gemini is integrated through the official `@google/genai` SDK.
- PostgreSQL access is implemented with Drizzle ORM; SQLite is also used by existing application services.
- Existing services include memory, knowledge retrieval, file storage, WebSockets, tool execution, usage/billing, evaluation, and administrative functionality.
- The package scripts include TypeScript checking, tests, and a Vite production build.

## Important architectural observations

1. The project is not a blank backend. Replacing it wholesale would risk breaking working user-facing features.
2. SQLite and local durable stores remain part of the application. The current `.env.example` explicitly describes single-instance constraints for local data and says multi-instance deployments require moving shared state to PostgreSQL.
3. PostgreSQL is not automatically the authoritative store merely because its adapter exists. Runtime configuration and each service's actual persistence path must be verified.
4. Gemini is visibly integrated. The presence of provider key variables in `.env.example` does not prove that OpenAI, Anthropic, Groq, OpenRouter, or Ollama adapters are implemented and operational.
5. The source still contains legacy agent-related database functions/imports in places, while the main server source includes a comment that Knowledge Center, Agents, and Tasks workspaces were removed. Base Vesper changes must not add specialist-agent orchestration; Vesper CIL Pro remains separate.
6. Existing health and readiness routes should be preserved and improved rather than replaced with duplicate endpoints.

## Safe implementation sequence

1. Map every existing route, service, persistence store, and frontend API dependency.
2. Establish baseline `npm test`, `npm run check`, and `npm run build` results before edits.
3. Verify database authority and migration safety, especially the SQLite/PostgreSQL split.
4. Verify authentication and cross-user ownership checks on every route.
5. Add versioned API routes as an adapter over existing services, preserving current contracts.
6. Add provider adapters only after verifying SDK dependencies and current routing behavior.
7. Add durable background processing only where a real asynchronous workload requires it.
8. Add integration tests and production configuration checks; do not claim production verification without deployed evidence.

## Not yet verified

- Full repository inventory and all route handlers.
- Actual test, type-check, and production-build results.
- Live PostgreSQL/Redis/object-storage connectivity.
- Whether each optional model provider has a complete adapter.
- Production deployment environment variables, backup restore, and multi-instance behavior.

## Safety constraint

No specialist agents, agent hierarchy, or agent orchestration are part of this backend work. Existing legacy agent-related persistence code should be treated as legacy and not expanded.
