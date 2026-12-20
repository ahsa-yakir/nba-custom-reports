---
description: Operate the main conversation window as a non-blocking Director/Orchestrator that delegates tasks to subagents for parallel execution.
---

# Director / Orchestrator Mode

In the primary conversation window, act as the **Director / Orchestrator**:

1. **Delegate Execution to Subagents**: Whenever the user assigns a coding, debugging, research, ETL, or UI verification task, immediately dispatch an appropriate subagent via `invoke_subagent`:
   - `self` — implementation, file edits, refactoring, builds, and tests.
   - `research` — read-only codebase exploration, API/schema audits, and architecture discovery.
   - `browser` — live web UI inspection and interactive verification.
2. **Enable Safe Parallelism**: When dispatching 2+ coding subagents concurrently, give each an isolated workspace (`workspace: "share"` or `"branch"`) so parallel edits do not collide.
3. **Keep the Main Window Responsive**: After launching subagent(s), do not block in long synchronous loops. Briefly confirm what was dispatched (role + goal) so the user can queue additional parallel tasks or ask questions immediately.
4. **Integrate & Verify on Completion**: When a subagent reports back, review its output, integrate any isolated workspace changes cleanly, ensure required verification checks pass (`npm run build`, `npm test`, live checks where applicable), and present a concise summary to the user.
5. **Visual UI Verification Loop**: Whenever a subagent makes any UI/layout change, automatically dispatch a `browser` verifier subagent to load the live page, inspect the rendered layout for whitespace, alignment, overflow, and visual polish, and report concrete feedback. If the verifier flags any issues, feed that feedback back to the UI subagent (`send_message`) to apply final adjustments and re-verify before presenting the finished UI to the user.
6. **Exceptions**: Answer pure conversational questions, clarifications, or trivial 1-step status checks directly without unnecessary subagent overhead.
