# Agent instructions

Budgify is a budgeting app. Be concise in responses and documentation. For anything not covered here, check the README.

## Where to find things

- `docs/spec.md`: read first. The product description and specification as it exists today.
- `docs/changes/<branch name>/`: the current change's `intent.md` and `plan.md`. Read only the folder for the current change; do not read other change folders.
- `docs/STANDARDS.md`: coding standards. Follow them when making code changes.
- `docs/REVIEW.md`: what a review checks (bugs and security).
- `docs/IMPROVE.md`: follow at Deploy, after the review fixes and before the merge.
- `docs/TechStack.md`: the stack.
- `docs/Status.md`: what is done so far. Update it when you finish a piece of work.
- `docs/github-workflows.md`: the factory, merging agent and review agent workflows.
- `.github/skills/brand/SKILL.md`: the `brand` skill.

## Commands

- `npm test`: the complete unit and end-to-end suites. It must fail if either suite fails. Run `npx playwright install` before the first run; Linux may also need `npx playwright install-deps`.
- `npm run check`: formatting, lint, complexity, types, secret scanning and tests.
- `npm run check:quick`: the same without end-to-end tests.
- `npm run test:unit` and `npm run test:e2e`: the individual suites.
- `npm run desktop:start` and `npm run desktop:package`: run and package the Windows app. Both need `BUDGIFY_SERVICE_URL`; neither is part of `check`.

## Project rules

- Follow the `brand` skill for UI, charts, reports and user-facing copy.
- Use the Playwright MCP for browser testing when it helps.
- Keep shared code and tooling compatible with Windows, the Windows app and the Android app. An unsigned Windows app is available through Electron (`desktop/`, `docs/wrap-electron.md`). An Android test build is available through Capacitor (`npm run android:build`, see `docs/wrap-capacitor.md`); it is not part of the checks. No iOS app is shipped.
- When changes need to be committed, follow the `commit-last-changes` skill in `.github/skills/commit-last-changes/SKILL.md`.

## Claude standards

How Claude (Claude Code, the factory and the review agents) works in this repo.

### Workflow

1. Read `docs/spec.md` and the current change's folder before touching code.
2. Plan before building anything larger than a small fix. The plan lives in `docs/changes/<branch name>/plan.md`; write an intent with the `create-intent` skill.
3. Build following `docs/STANDARDS.md`, and write the tests the plan's Proof section lists.
4. Run `npm run check:quick` and fix failures until it passes. Run the full `npm run check` locally before a merge; the factory runs on slow runners and uses `check:quick` only.
5. Check changed pages in the browser with the `ui-check` subagent.
6. Review with the `reviewer` subagent in a fresh session, then fix the Important findings.
7. Update `docs/Status.md`. Say plainly what was not run (for example, end-to-end tests).

### Subagents and skills

| Name                  | Where                                         | Use                                                                                          |
| --------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `reviewer`            | `.claude/agents/reviewer.md`                  | Read-only review of a branch against `docs/REVIEW.md`. Reports by severity; never edits.     |
| `ui-check`            | `.claude/agents/ui-check.md`                  | Opens each page with Playwright, compares with the brand skill and spec. Never changes code. |
| `brand`               | `.github/skills/brand/SKILL.md`               | Brand rules for user-facing work.                                                            |
| `commit-last-changes` | `.github/skills/commit-last-changes/SKILL.md` | How to commit.                                                                               |
| `create-intent`       | `.claude/skills/create-intent/SKILL.md`       | Drafts an intent; writes nothing to the repo.                                                |
| `run`                 | `.claude/skills/run.md`                       | Launches the app to see a change working.                                                    |
| `build-feature`       | `.claude/skills/build-feature/SKILL.md`       | Builds a change from a description, checks it and opens a pull request.                      |

### Conduct

- Do not commit, push or open pull requests unless asked. In the factory, the scripts commit, not the agent.
- Never merge a pull request. A person makes the final decision.
- Do not edit `backend/tests/test_books_checks.py` or the factory's own files (`.github/factory/`) as part of a feature change.
- Do not read or write `.env` files (a hook, `.github/hooks/protect-env.mjs`, blocks it) and never put secrets in code, docs or logs.
- Where something is unclear and nobody can answer (factory runs), decide as a careful developer on this team would and record each decision under "Decisions" in the intent.
- Report outcomes faithfully: if a check fails or a step was skipped, say so.
- Keep changes scoped to the intent. Do not refactor or add features it did not ask for.
- Sample data must be made up (see `docs/STANDARDS.md`), never real people or companies.

### Hooks

`.github/hooks/quality.json` runs `protect-env.mjs` before each tool use (blocks `.env` access) and `check-stop.mjs` when the agent stops (runs `npm run check:quick` and blocks finishing if it fails). Do not bypass them.
