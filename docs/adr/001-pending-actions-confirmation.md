# ADR-001: Code-Enforced `pending_actions` vs. AI SDK Tool Approval

- **Status:** Accepted
- **Date:** 2026-12-15
- **Related:** `docs/ARCHITECTURE.md` (D-2, §6.3), `docs/SECURITY.md` (`T1`, `T11`), `docs/PHASES.md` (Phase 6)

## Context
Destructive actions (such as `deleteTask`) must require explicit user confirmation enforced in code (`FR-SAFE-001`, `FR-SAFE-002`). Vercel AI SDK v7 supports built-in `needsApproval` / `toolApproval` UI flows, while our initial architecture (Decision D-2) proposed an explicit `pending_actions` database table and `/api/confirmations/:id/{confirm,cancel}` endpoints.

## Options Considered
1. **AI SDK `needsApproval` / `toolApproval`:**
   - Pros: Built into the AI SDK stream protocol (`approval-requested` / `approval-responded` parts) and `useChat` (`addToolApprovalResponse`).
   - Cons: Ties confirmation state, expiry, and replay protection to client-supplied chat payloads and SDK major-version semantics; harder to enforce server-side TTL expiry and single-use guarantees across reloads or non-chat endpoints.
2. **Database-backed `pending_actions` + dedicated confirmation endpoints:**
   - Pros: Server-owned state in PostgreSQL (`PENDING` / `CONFIRMED` / `CANCELLED` / `EXPIRED`), strict `user_id` ownership check, atomic transactional single-use claiming, configurable TTL (`CONFIRMATION_TTL_MINUTES`), works across page reloads, and remains completely independent of AI SDK major-version changes.
   - Cons: Requires a `pending_actions` table, two REST endpoints, and a small `ConfirmationCard` component.

## Decision
Keep the **`pending_actions` table and `/api/confirmations/:id/{confirm,cancel}` endpoints** as the primary security boundary for destructive actions.

## Consequences
- Safety guarantees (`FR-SAFE-001`, `FR-SAFE-002`, `T11`) are enforced purely in SQL transactions inside `ConfirmationRepository` + `ConfirmationService`.
- Future destructive tools (for example bulk delete) can reuse `pending_actions` with new `action_type` values without altering the chat transport or upgrading AI SDK coupling.
