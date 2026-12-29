# Vesper Developer API v1

Base path: `/api/v1`

The v1 API is mounted inside the existing Express server. It does not replace the browser application's existing routes.

## Authentication

Use a Vesper session token or a developer key in the HTTP Authorization header:

```http
Authorization: Bearer vsk_live_REDACTED
```

Create, list, and revoke developer keys while signed in to Vesper using a normal browser session. The raw key is displayed once. PostgreSQL stores only its SHA-256 hash. Keys are owner-bound, scope-limited, and can expire or be revoked.

Supported scopes:

- `account:read`
- `chat:read`
- `chat:write`
- `embeddings:write`
- `files:write`
- `models:read`
- `usage:read`

The default key scopes are `chat:read`, `chat:write`, and `models:read`.

## Endpoints

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| GET | `/health` | Public | API status |
| GET | `/models` | Public | List provider models configured on this server |
| GET | `/api-keys` | Vesper session | List key metadata; never returns token secrets |
| POST | `/api-keys` | Vesper session | Create a scoped developer key |
| DELETE | `/api-keys/{id}` | Vesper session | Revoke an owned key |
| GET | `/account` | `account:read` | Current account metadata |
| GET | `/usage` | `usage:read` | Current plan and usage counters |
| GET | `/conversations` | `chat:read` | List owned conversations |
| POST | `/chat/completions` | `chat:write` | Multi-provider completion; supports SSE |
| POST | `/embeddings` | `embeddings:write` | Gemini text embeddings |
| POST | `/files` | `files:write` | Upload and index an owned document |

All paths are relative to `/api/v1`.

## Chat completion

Example request:

```json
{
  "messages": [
    { "role": "system", "content": "Answer clearly and accurately." },
    { "role": "user", "content": "Explain PostgreSQL indexing." }
  ],
  "temperature": 0.4,
  "max_tokens": 1200
}
```

Optional fields: `provider` (`gemini`, `openai`, `anthropic`, `groq`, `openrouter`, `ollama`), `model`, `stream`, and `conversation_id`.

When no provider is explicitly selected, Vesper tries the configured providers in `VESPER_PROVIDER_ORDER`. A fallback is returned with the actual provider and model used. If an explicit provider is selected, Vesper does not silently switch to a different provider.

Set `stream: true` to receive Server-Sent Events ending with `data: [DONE]`.

Usage token counts returned by the gateway are marked as estimated when the upstream provider does not supply actual token usage.

## Provider configuration

Configure only the providers you intend to use. Credentials remain server-side.

- Gemini: `GEMINI_API_KEY`; optionally `GEMINI_CHAT_MODEL`.
- OpenAI: `OPENAI_API_KEY` and `OPENAI_CHAT_MODEL`.
- Anthropic: `ANTHROPIC_API_KEY` and `ANTHROPIC_CHAT_MODEL`.
- Groq: `GROQ_API_KEY` and `GROQ_CHAT_MODEL`.
- OpenRouter: `OPENROUTER_API_KEY` and `OPENROUTER_CHAT_MODEL`.
- Ollama: `OLLAMA_BASE_URL` and `OLLAMA_MODEL`.

Use `VESPER_PROVIDER_ORDER` to control fallback priority and `VESPER_PROVIDER_TIMEOUT_MS` to configure the bounded upstream timeout.

The public model list includes only providers for which this server has the required configuration. It does not probe or guarantee upstream availability.

## PostgreSQL migration

Developer keys require PostgreSQL. Back up the database first, configure the existing `SQL_HOST`, `SQL_PORT`, `SQL_DB_NAME`, `SQL_USER`, and `SQL_PASSWORD` variables, then run:

```bash
npm run db:migrate
```

The migration creates `api_keys` and `app_schema_migrations`; it does not drop or rewrite existing user data. Run it before creating developer API keys.

## Limits and current implementation boundaries

- Chat requests are limited to 50 messages and 100,000 combined message characters.
- File uploads reuse the existing secure file-storage and document extraction pipeline; the existing 10 MB file limit applies.
- Embeddings currently use the existing Gemini embedding integration. A separate embedding-provider fallback is not implemented.
- The v1 text gateway implements Gemini, OpenAI, Anthropic, Groq, OpenRouter, and Ollama chat adapters. It does not expose provider tool-calling or structured JSON-schema modes.
- Conversation records are written to the existing local store and mirrored to PostgreSQL when configured.
- The existing core UI chat endpoint remains on the original chat orchestrator. For text-only turns, it now uses the configured alternate providers when Gemini is unavailable or fails before emitting a response. Tool-execution and attachment-heavy turns stay on their existing safe fallback path until those capabilities are implemented by each provider.
- Redis-backed distributed rate limiting, durable job queues, pgvector migrations, object-store migration, and model-specific monetary cost estimation are not part of this initial v1 foundation increment.
- Production verification requires live provider credentials, PostgreSQL, persistent file storage, and deployment-specific tests.
