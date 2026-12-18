# AI Agent TODO

A TODO app with two ways to manage tasks:

1. **Classic mode:** normal list, forms and filters.
2. **Agent mode:** chat (and later voice). An LLM chooses tools, the tools call the same `TaskService`, and results go back to the model for the final answer.

The TODO domain is a vehicle for learning how an AI agent works internally.

## Status

Track progress in [`docs/PHASES.md`](docs/PHASES.md). Current phase: **Phase 7 complete (all v1 phases complete)**.

## Documentation

| File | What it is |
|---|---|
| [`AGENTS.md`](AGENTS.md) | Rules for AI coding agents |
| [`docs/SRS.md`](docs/SRS.md) | Requirements (what to build) |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Layers, folder structure, data model, flows |
| [`docs/PHASES.md`](docs/PHASES.md) | Build order with checklists |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Threats and controls |
| [`docs/API.md`](docs/API.md) | REST API contract |
| [`docs/EVALS.md`](docs/EVALS.md) | Agent prompt evaluation suite (32 cases) |
| [`docs/adr/001-pending-actions-confirmation.md`](docs/adr/001-pending-actions-confirmation.md) | ADR: DB-backed `pending_actions` confirmation vs SDK tool approval |

## Prerequisites

- Node.js (LTS) and npm
- PostgreSQL 13 or newer, installed natively (no Docker needed)
- An API key for Anthropic or OpenAI (needed from Phase 2)

## Setup

1. Create the databases:
   ```bash
   psql -U postgres -c "CREATE DATABASE todoagent_dev;"
   psql -U postgres -c "CREATE DATABASE todoagent_test;"
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create your env files (`.env` for common non-secret defaults and `.env.local` for secrets/local overrides):
   ```bash
   cp .env.example .env.local
   ```
4. Apply migrations:
   ```bash
   npm run db:migrate
   ```
5. Start the app:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000 and check http://localhost:3000/api/health.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run test` | Unit, mocked-agent tests (no network) |
| `npm run test:integration` | Tests against `todoagent_test` |
| `npm run test:live` | Real model calls (manual, costs money) |
| `npm run db:generate` / `db:migrate` / `db:studio` | Database migrations and viewer |
| `npm run agent:cli` | Run the agent in the terminal and print each step (Phase 3) |
| `npm run evals` | Dry-run agent eval suite; pass `-- --live` for live LLM + DB evals (Phase 6) |

## Environment variables

See `.env.example`. Common non-secret defaults live in `.env`; real keys and database URLs go only in `.env.local`. Neither `.env` nor `.env.local` is committed.

Default LLM selection (SRS D-4): `AI_PROVIDER=google`, `AI_MODEL=gemini-3.5-flash-lite`.
Voice defaults: `NEXT_PUBLIC_ENABLE_VOICE=true`, `NEXT_PUBLIC_VOICE_DEFAULT_LANG=en-IN` (`en-IN` | `hi-IN`).

## Voice & Hinglish Manual Test Notes (Phase 7)

- **Supported browsers:** Chrome or desktop Edge (`SpeechRecognition` / `webkitSpeechRecognition` + `speechSynthesis`). Firefox and other unsupported browsers disable the mic button and display an inline explanation without breaking text chat.
- **Language tips for Hinglish:**
  - Use **`en-IN`** (default) for mixed English + Romanized Hinglish commands such as `"Add task buy milk tomorrow 5pm"` or `"kal 5 baje milk lana add kar"`. Browser speech recognition tends to transcribe English nouns (`milk`, `meeting`, `priority`) more reliably under `en-IN`.
  - Switch to **`hi-IN`** when speaking predominantly Hindi phrases; the LLM understands Devanagari and Romanized Hindi identically.
- **Auto-send & Speak-back:**
  - **Auto-send** defaults to **off** so spoken transcripts land in the chat input box first for review/editing before pressing **Send**.
  - Click **Speak** in the chat header to enable/disable reading completed assistant replies aloud in the selected voice language.

## Tech versions

| Tool | Version |
|---|---|
| Node.js | 24.19.0 |
| Next.js | 16.5.1 |
| TypeScript | 6.0.3 |
| AI SDK (`ai`) | 7.1.5 (`@ai-sdk/react` 4.0.201, `@ai-sdk/google` 4.0.139, `@ai-sdk/openai` 4.0.134, `@ai-sdk/anthropic` 4.0.120) |
| Drizzle ORM | 0.45.4 |
| PostgreSQL | 18.7 |

## Troubleshooting

- **`/api/health` says database down:** check that PostgreSQL is running and `DATABASE_URL` is correct.
- **Chat says the model is unavailable:** check `AI_PROVIDER`, `AI_MODEL` and the matching API key.
- **Voice button missing:** use Chrome or Edge; other browsers may not support speech recognition.

## Using this repo with an AI coding agent

Start each session with:

> Read AGENTS.md and docs/SRS.md. Implement only Phase N from docs/PHASES.md. Show your implementation plan first and wait for my approval before writing code.
