# API Reference

All endpoints share one consistent error format ([ARCHITECTURE.md](ARCHITECTURE.md) §9):

```json
{
  "error": {
    "code": "VALIDATION_ERROR | NOT_FOUND | CONFLICT | RATE_LIMITED | MODEL_UNAVAILABLE | INTERNAL",
    "message": "Human-readable error message",
    "details": {}
  }
}
```

Every response includes an `x-request-id` header.

---

## Health

### `GET /api/health`
Checks application and PostgreSQL database connectivity.

- **200 OK** (DB connected) or **503 Service Unavailable** (DB disconnected):
```json
{
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-12-15T12:00:00.000Z",
  "requestId": "uuid"
}
```

---

## Tasks

### Task Object (`TaskDTO`)
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "userId": "local-user",
  "title": "Buy milk",
  "description": "2 liters",
  "completed": false,
  "dueDate": "2026-12-16T11:30:00.000Z",
  "priority": "MEDIUM",
  "createdAt": "2026-12-15T12:00:00.000Z",
  "updatedAt": "2026-12-15T12:00:00.000Z"
}
```

### `GET /api/tasks`
Lists tasks owned by the current user (`FR-TASK-002`, `FR-TASK-010`).

- **Query parameters (all optional):**
  - `status`: `all` (default) | `pending` | `completed`
  - `priority`: `LOW` | `MEDIUM` | `HIGH`
  - `dueBefore`: ISO 8601 datetime with offset (e.g. `2026-12-20T00:00:00Z`)
  - `dueAfter`: ISO 8601 datetime with offset
  - `q`: case-insensitive substring search across `title` and `description` (max 200 chars)
  - `sortBy`: `createdAt` (default) | `dueDate` | `priority`
  - `sortOrder`: `desc` (default) | `asc`
  - `limit`: integer `1`–`200`
- **200 OK:** `{ "tasks": TaskDTO[] }`
- **400 Bad Request:** `VALIDATION_ERROR`

### `POST /api/tasks`
Creates a new task (`FR-TASK-001`).

- **Request body:**
  - `title` (string, required, 1–200 chars)
  - `description` (string | null, optional, max 2000 chars)
  - `dueDate` (ISO 8601 datetime string | null, optional)
  - `priority` (`LOW` | `MEDIUM` | `HIGH`, optional, default `MEDIUM`)
- **201 Created:** `{ "task": TaskDTO }`
- **400 Bad Request:** `VALIDATION_ERROR`

### `GET /api/tasks/:id`
Returns a single task owned by the current user (`FR-TASK-003`).

- **200 OK:** `{ "task": TaskDTO }`
- **400 Bad Request:** `VALIDATION_ERROR` (invalid UUID)
- **404 Not Found:** `NOT_FOUND` (missing or owned by another user)

### `PATCH /api/tasks/:id`
Partially updates a task (`FR-TASK-004`). At least one field must be sent.

- **Request body:** any subset of `title`, `description` (nullable), `dueDate` (nullable), `priority`, `completed`.
- **200 OK:** `{ "task": TaskDTO }`
- **400 Bad Request:** `VALIDATION_ERROR` (empty body or invalid fields)
- **404 Not Found:** `NOT_FOUND`

### `DELETE /api/tasks/:id`
Deletes a task (`FR-TASK-005`).

- **204 No Content:** empty body
- **400 Bad Request:** `VALIDATION_ERROR`
- **404 Not Found:** `NOT_FOUND`

### `POST /api/tasks/:id/complete`
Marks a task completed idempotently (`FR-TASK-006`).

- **200 OK:** `{ "task": TaskDTO }` (`completed: true`)
- **400 Bad Request:** `VALIDATION_ERROR`
- **404 Not Found:** `NOT_FOUND`

---

## Conversations

### `GET /api/conversations`
Lists conversations owned by the current user, ordered by newest activity first (`FR-CONV-002`).

- **200 OK:** `{ "conversations": ConversationDTO[] }`

### `POST /api/conversations`
Creates a new conversation (`FR-CONV-001`).

- **Request body (optional):** `{ "title"?: string }`
- **201 Created:** `{ "conversation": ConversationDTO }`

### `GET /api/conversations/:id`
Loads a conversation and its persisted messages (`FR-CONV-002`, `FR-CONV-003`).

- **200 OK:** `{ "conversation": ConversationDetailDTO }`
- **404 Not Found:** `NOT_FOUND` (missing or owned by another user)

### `PATCH /api/conversations/:id`
Renames a conversation (`FR-CONV-002`).

- **Request body:** `{ "title": string }`
- **200 OK:** `{ "conversation": ConversationDTO }`
- **404 Not Found:** `NOT_FOUND`

### `DELETE /api/conversations/:id`
Deletes a conversation and cascades to its messages (`FR-CONV-007`).

- **204 No Content**
- **404 Not Found:** `NOT_FOUND`

---

## Agent Chat

### `POST /api/chat`
Persists the user message, loads the last `MAX_HISTORY_MESSAGES` from PostgreSQL, runs the agent tool loop (up to `MAX_AGENT_STEPS`), streams AI SDK UI message chunks, and persists the assistant message (`parts`) on finish (`FR-AGENT-001`, `FR-CONV-003` to `006`).

- **Request body:** `{ "conversationId"?: string, "id"?: string, "message"?: UIMessage, "messages"?: UIMessage[] }`
- **Response headers:** `x-request-id`, `x-conversation-id`
- **400 Bad Request:** `VALIDATION_ERROR`
- **404 Not Found:** `NOT_FOUND` (foreign or nonexistent `conversationId`)
- **503 Service Unavailable:** `MODEL_UNAVAILABLE`

---

## Confirmations & Trace (Phase 6)

### `POST /api/confirmations/:id/confirm`
Executes a pending destructive action (`FR-SAFE-001`, `FR-SAFE-002`). Single-use, user-scoped, and expires after `CONFIRMATION_TTL_MINUTES` (default 10).

- **200 OK:** `{ "confirmation": { "confirmationId", "status": "CONFIRMED", "actionType", "taskId", "title", "summary" } }`
- **404 Not Found:** `NOT_FOUND` (missing or owned by another user)
- **409 Conflict:** `CONFLICT` (already confirmed/cancelled or expired)

### `POST /api/confirmations/:id/cancel`
Cancels a pending destructive action without modifying tasks.

- **200 OK:** `{ "confirmation": { "confirmationId", "status": "CANCELLED", ... } }`
- **404 Not Found:** `NOT_FOUND`
- **409 Conflict:** `CONFLICT`

### `GET /api/conversations/:id/trace`
Returns recorded `tool_call_logs` and aggregated duration/token usage for a conversation (`FR-CHAT-004`, `FR-TOOL-004`).

- **200 OK:** `{ "trace": { "logs": ToolCallLogDTO[], "summary": { "totalCalls", "totalDurationMs", "totalInputTokens", "totalOutputTokens" } } }`
- **404 Not Found:** `NOT_FOUND`
