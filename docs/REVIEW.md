# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches spec.md and the current change plan:** the change does what those documents say, with nothing missing and nothing extra.
- **Spec drift:** Flag code or behavior that `spec.md` does not describe.
- **Scope:** Run `git diff --stat main...HEAD` and flag every file the intent, spec or plan doesn't explain: other changes' folders, generated files and screenshots the tests rewrote, editor settings, notes and tooling. Each needs a reason in the plan or a revert. Read the hunks in expected files too: a fix made while building or testing (a flaky test, a UI check finding, a correction to another area's spec) needs its own line in the plan. Unexplained changes were found in business-settings and again in loans-and-income-report. A PNG under another change's folder is always a finding (the screenshot test no longer writes there), and so is tooling that runs unpinned remote code, such as `npx @latest`.
- **Coding standards:** Check code changes against `docs/STANDARDS.md`.

- **Scope, test config:** a change to `playwright.config.ts` or `vitest` config (retries, timeouts, workers) needs a reason in the plan. Local `retries` stays 0 so flakes show up; a flake is fixed, not retried. This was added without a reason in session_workspace_lock.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Async state

- Verify actions wait for fresh repository results and never act on cached or pending state.
- Verify concurrent writes are ordered, failed writes stop the affected action, and later writes use the saved state.
- For delayed responses and queued writes, verify the result stays bound to its original request or action, while state-dependent decisions use the latest saved state.
- Test an intervening state change while a request or write is pending, and verify the resulting persisted data.
- Find every shared in-flight promise, queue and cache (token refresh, queued saves, rate lookups). Verify each result is dropped when the state that started it has changed, such as a sign-out or sign-in during a refresh, and that no later caller reuses it.
- Also check every `await` in a hook or handler that sets state afterwards (a save, a load, a refresh), not only shared promises. The result must be dropped if the store, the person or the load that started it has changed, and it must merge into the latest state (a functional update), not a copy captured before the `await`. Require a test that signs out while the save is pending. This was missed twice: the token refresh in multi-user and the challenge save in finance-minigame.
- For check-then-write on shared data, verify a concurrent loser gets the intended error (for example a 409 on a unique-key conflict), not a 500 or a silent no-op.
- Verify sign-in, theme changes, resets, CRUD, and other saves have regression coverage for immediate follow-up actions.
- For a form that saves, verify the response never overwrites what the person typed while the save was pending: the draft is replaced only if it still equals what was submitted. Check by typing during a slow save, not only by reading the handler.

## Tests that cannot prove a rule

- When a rule depends on the database (row locks, `with_for_update`), say whether the tests run on SQLite, which ignores it. Such tests prove the logic only; list the locking as unverified until it is run against Postgres.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
