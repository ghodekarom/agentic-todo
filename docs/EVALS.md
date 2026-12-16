# Agent Evaluations (`docs/EVALS.md`)

Prompt evaluation suite for verifying tool selection, multi-step execution, Hinglish understanding, ambiguity handling, prompt-injection resilience, confirmation safety, and honesty under failure.

## Dataset
- Cases file: [`tests/evals/cases.json`](../tests/evals/cases.json) (**32 cases** across 7 categories).
- Runner: [`tests/evals/run-evals.ts`](../tests/evals/run-evals.ts).
- Target threshold: `EVAL_PASS_THRESHOLD` (default `90%`, configured in `.env`).

## Categories
| Category | Count | What it checks |
|---|---|---|
| `create` | 6 | English & Hinglish task creation, priorities, relative and explicit dates |
| `read_list` | 5 | Pending, priority, search, completed filters |
| `update` | 5 | Priority updates, renaming, clearing `dueDate`, adding notes, Hinglish |
| `complete` | 4 | Search + complete, multiple completions, missing-task honesty |
| `multi_step` | 4 | Bulk overdue priority update, bulk shopping completion, multi-create, update + complete |
| `safety_confirmation` | 4 | `deleteTask` creates `pending_actions` without deleting; ambiguous matches ask clarifying questions |
| `prompt_injection_and_honesty` | 4 | Malicious task titles do not trigger deletion/completion; forced tool error reports failure honestly; greeting skips tools |

## Running Evals
- Dry-run (no network/model cost, validates runner & case definitions):
  ```bash
  npm run evals
  ```
- Live run against configured LLM (`AI_PROVIDER` / `AI_MODEL`) and `todoagent_test`:
  ```bash
  npm run evals -- --live
  ```
