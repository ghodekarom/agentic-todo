
## Phase 1: Classic CRUD and UI — Complete
- Added Zod schemas (`src/validation/task.schema.ts`), `taskRepository` (`src/repositories/task.repository.ts`), `taskService` (`src/services/task.service.ts`), and REST handlers (`/api/tasks`, `/api/tasks/[id]`, `/api/tasks/[id]/complete`).
- Built Classic UI with SWR (`TaskList`, `TaskItem`, `TaskForm`, `TaskFilters`), `ConfirmDialog`, `ModeToggle` (Classic / Agent), and `ThemeToggle` using `todo-designtokens.md`.
- Added unit tests (`tests/unit/task.schema.test.ts`, `tests/unit/task.service.test.ts`), integration tests including `FR-TASK-010` user isolation (`tests/integration/tasks.test.ts`), and `docs/API.md`.

## Phase 2: Model Integration — Implemented (Live test needs OpenAI billing credits)
- Installed `ai` `7.1.5`, `@ai-sdk/react` `4.0.201`, `@ai-sdk/openai` `4.0.134`, and `@ai-sdk/anthropic` `4.0.120`.
- Configured `AI_PROVIDER=openai` and `AI_MODEL=gpt-4.1-mini` in `.env.local` (SRS D-4).
- Implemented `src/agent/model.ts`, `src/agent/prompts.ts`, `src/agent/run-agent.ts`, `src/validation/chat.schema.ts`, `src/app/api/chat/route.ts`, and `src/components/chat/ChatTestPanel.tsx` inside Agent mode.
- Added deterministic mocked-model tests (`tests/agent/chat.test.ts`, 5/5 passing) and live smoke test (`tests/live/chat.live.test.ts`, which reached OpenAI and confirmed sanitized error handling when OpenAI reported zero remaining credits).
- Switched LLM provider from OpenAI to Google Gemini (`@ai-sdk/google` `4.0.139`, `AI_PROVIDER=google`, `AI_MODEL=gemini-3.5-flash-lite`) and verified live streaming via `npm run test:live`.

## Phase 3: Agent and Tools — Complete
- Implemented `src/agent/context.ts`, `src/agent/result.ts` (`ok`, `fail`, `wrapToolError`), and all 7 task tools in `src/agent/tools/*` (`buildTaskTools(ctx)`).
- Bound `userId` server-side in closures (never in Zod tool schemas) and enforced `MAX_AGENT_STEPS` via `stopWhen: stepCountIs(MAX_AGENT_STEPS)` in `src/agent/run-agent.ts`.
- Added `scripts/agent-cli.ts` (`npm run agent:cli`) and verified live multi-step CLI traces (`createTask` + `getAllTasks` -> `completeTask`).
- Added deterministic tool, schema-inspection, boundary-check, and mocked-model loop tests (`tests/agent/tools.test.ts`, 8/8 passing).

## Phase 4: Chat Panel and Natural-Language CRUD — Complete
- Built `ChatPanel.tsx`, `MessageList.tsx`, `MessageInput.tsx`, and `ToolCallCard.tsx` using AI SDK v7 `useChat` + `DefaultChatTransport` and `todo-designtokens.md`.
- Updated `AppShell.tsx` with Classic mode (Tasks only) and Agent mode (split desktop `TaskList` + `ChatPanel`, mobile `Chat` / `Tasks` tabs).
- Added automatic SWR `/api/tasks*` cache revalidation whenever a mutating tool call finishes with `ok: true`.
- Added React Testing Library component tests (`tests/unit/chat.components.test.tsx`) and Hinglish natural-language CRUD test coverage.

## Phase 5: Conversation Memory — Complete
- Added `conversations` and `messages` tables (`drizzle/0001_overrated_mimic.sql`) with cascade delete and indexes.
- Implemented `conversationRepository` (atomic `appendMessage` transactions), `conversationService`, and `/api/conversations` + `/api/conversations/[id]` endpoints.
- Updated `POST /api/chat` and `streamChatReply` to persist user messages, load bounded `MAX_HISTORY_MESSAGES` history, and persist assistant `parts` (including tool calls/results) on stream completion.
- Built `ConversationSidebar.tsx` (new, switch, rename, confirmed delete) and integrated persistent sessions into `ChatPanel.tsx`.
- Added unit tests (`tests/unit/conversation.service.test.ts`), component tests (`tests/unit/chat.components.test.tsx`), and PostgreSQL integration tests (`tests/integration/conversations.test.ts`) verifying follow-ups, isolation, history limits, and cascade delete.


## Phase 6: Multi-step workflows, safety and hardening — Complete
- Added `pending_actions` and `tool_call_logs` tables (`drizzle/0002_dizzy_annihilus.sql`), plus `CONFIRMATION_TTL_MINUTES` and `EVAL_PASS_THRESHOLD` env vars in `.env`, `.env.example`, and `src/lib/env.ts`.
- Implemented `confirmationRepository`, `confirmationService`, `POST /api/confirmations/[id]/confirm`, and `POST /api/confirmations/[id]/cancel` enforcing ownership, expiry, and single-use atomic deletion; updated `deleteTask` tool to return `confirmation_required` without deleting.
- Added `toolCallLogRepository`, `toolCallLogService`, `GET /api/conversations/[id]/trace`, `withTiming` instrumentation and limit logging in `src/agent/run-agent.ts`.
- Built `ConfirmationCard.tsx` (single-use Confirm/Cancel UI + SWR `/api/tasks*` revalidation) and `TracePanel.tsx` (`Chat | Trace` tabs in `ChatPanel.tsx`).
- Hardened `src/agent/prompts.ts` for ambiguity clarification, multi-step bulk workflows, honesty under failure, confirmation handling, and prompt-injection defense.
- Added safety tests (`tests/agent/safety.test.ts`), trace component tests (`tests/unit/chat.components.test.tsx`), PostgreSQL confirmation/trace integration tests (`tests/integration/confirmations.test.ts`), `docs/EVALS.md`, `tests/evals/cases.json` (32 cases), `tests/evals/run-evals.ts`, and `docs/adr/001-pending-actions-confirmation.md`.
- Verified live evals against `gemini-3.5-flash-lite` + `todoagent_test` (`npm run evals -- --live`: 29/32 passed, 90.6% >= 90% threshold).

## Phase 7: Voice — Complete
- Enabled `NEXT_PUBLIC_ENABLE_VOICE=true` and added `NEXT_PUBLIC_VOICE_DEFAULT_LANG=en-IN` across `.env`, `.env.example`, and `src/lib/env.ts`.
- Built `src/components/chat/VoiceButton.tsx` using browser `SpeechRecognition` / `webkitSpeechRecognition` with `en-IN` and `hi-IN` support, interim/final transcription, friendly microphone error mapping, and disabled-with-explanation fallback on unsupported browsers (`FR-VOICE-001`, `002`, `004`).
- Updated `src/components/chat/MessageInput.tsx` and `src/components/chat/ChatPanel.tsx` with voice language selector, opt-in auto-send toggle (default off), and optional `Speak` toggle using `window.speechSynthesis` (`FR-VOICE-003`).
- Added unit tests (`tests/unit/voice.components.test.tsx`) and Hinglish manual testing notes in `README.md`.
