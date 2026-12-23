# GitHub workflows: factory, merging agent, review agent

How Budgify's automation is put together. Sources: `.github/workflows/*.yml`, `.github/factory/factory.mjs` and the stage prompts in `.github/factory/`.

## 1. Overview

| Workflow      | File                | Trigger                                              | Job                                                                                                      |
| ------------- | ------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Factory       | `factory.yml`       | Issue labelled `factory` (owner only), or manual run | Takes an intent issue to a ready pull request: Plan, Design, Build, Test, draft PR, Review, Review fixes |
| Merging agent | `merging-agent.yml` | Push to `main`, or manual run with a branch          | Merges `main` into each open factory PR, resolves conflicts, re-runs checks                              |
| Review agent  | `review.yml`        | PR `opened` or `ready_for_review`                    | Reviews PRs that people open, with the same `reviewer` subagent                                          |
| CI            | `ci.yml`            | Every push and PR                                    | gitleaks, `npm run check:quick`, i18n check, build                                                       |
| Deploy        | `deploy.yml`        | CI succeeds on `main`                                | Calls the Render deploy hook                                                                             |

All three agent workflows run `node .github/factory/factory.mjs <command>`. Claude Code signs in with the `CLAUDE_CODE_OAUTH_TOKEN` secret. GitHub calls use the workflow's own `GITHUB_TOKEN`.

## 2. Structure

```
.github/
├── workflows/
│   ├── factory.yml          # issue -> ready PR
│   ├── merging-agent.yml    # keeps open factory PRs current with main
│   ├── review.yml           # reviews human-opened PRs
│   ├── ci.yml               # checks on every push / PR
│   └── deploy.yml           # Render deploy after CI on main
└── factory/
    ├── factory.mjs          # the runner: start | stage | pull-request | post-review | finish | merge | review-pr | failed
    ├── 1-plan.md            # prompts, one per stage
    ├── 2-design.md
    ├── 3-build-plan.md
    ├── 4-build.md
    ├── 5-test.md
    ├── 6-review.md
    ├── 7-review-fix.md
    ├── merge.md             # merging agent prompt
    └── review-pr.md         # review agent prompt
.claude/agents/reviewer.md   # the reviewer subagent (rules: docs/REVIEW.md)
.claude/agents/ui-check.md   # browser check used in the Test stage
```

### Trust boundary

Every workflow copies `.github/factory/` from `origin/<default branch>` into `$RUNNER_TEMP` (`git archive`) and runs it from there. A branch under work cannot rewrite the factory's rules for itself. The same idea protects `backend/tests/test_books_checks.py` (`PROTECTED`): `guardProtected()` fails the run if a branch changes it once `main` has it.

## 3. Factory (`factory.yml`)

**Trigger.** `issues: labeled` where the label is `factory` and the sender is the repo owner, or `workflow_dispatch` with inputs `issue` and `from` (a stage name). Concurrency group `factory-issue-<n>`; timeout 340 min.

**Setup steps.** checkout (full history) → Node 26 → uv → copy factory scripts from default branch → gitleaks (pinned SHA256) → ruff 0.17.6 and ty 0.0.110 (needed by the lefthook pre-commit hook) → install Claude Code, `npm ci`, `uv sync --frozen` → name the branch.

**Branch naming.** The issue title minus a leading `Intent:`, lowercased, non-alphanumerics replaced with `-`. `from=plan` creates the branch; any later stage switches to it. The issue body becomes `{{INTENT}}` in the prompts.

```mermaid
flowchart TD
    A[Issue labelled 'factory' by owner] --> S[start: create branch, post checklist comment]
    S --> P[Plan]
    P --> D[Design]
    D --> BP[Build: plan.md]
    BP --> B[Build]
    B --> T[Test]
    T --> PR[Open draft PR, label 'factory']
    PR --> R[Review - second agent, fresh session]
    R --> PC[post-review: comment report on PR]
    PC --> RF[Review fixes]
    RF --> F[finish: PR ready, set status, checklist done]
    F --> H[A person reviews and merges]
    S -.failure at any step.-> X[failed: mark checklist where it stopped]
```

### Stages

| Stage        | Prompt            | Session           | Commit message              | Output                                                           |
| ------------ | ----------------- | ----------------- | --------------------------- | ---------------------------------------------------------------- |
| plan         | `1-plan.md`       | `plan` (fresh)    | `Plan: intent.md agreed`    | `docs/changes/<branch>/intent.md`, with at most five "Decisions" |
| design       | `2-design.md`     | `plan` (resumed)  | `Design: the spec`          | `docs/spec.md` and `docs/specs/*` updated                        |
| build-plan   | `3-build-plan.md` | `plan` (resumed)  | `Build: plan.md`            | `plan.md`: Files that change, Order of work, Risks, Proof        |
| build        | `4-build.md`      | `build` (fresh)   | `Build: <title>`            | Code and the tests listed under Proof                            |
| test         | `5-test.md`       | `build` (resumed) | `Test: checks and ui-check` | `npm run check:quick` green, `ui-check.md`                       |
| pull-request | (none)            | -                 | -                           | Branch pushed, draft PR with the intent as body, label `factory` |
| review       | `6-review.md`     | `review` (fresh)  | `Deploy: review`            | `review.md` by the `reviewer` subagent                           |
| review-fix   | `7-review-fix.md` | `build` (resumed) | `Deploy: review fixes`      | Important findings fixed, `check:quick` green                    |
| finish       | (none)            | -                 | -                           | `gh pr ready`, status `factory / npm run check:quick` = success  |

**Sessions.** Plan, Design and Build-plan share one Claude session. Build, Test and Review-fix share another, so the builder keeps its context. Review always starts fresh, so the reviewer is independent of the builder.

**Checklist comment.** `start` posts a comment on the issue (Plan, Design, Build, Test, Pull request, Review, Review fixes) and `factory.mjs` edits it after each stage. On failure the current item shows "(stopped: see the run)".

**Per-stage mechanics (`factory.mjs stage <name>`).**

1. Skip if the stage is before `FROM`.
2. Run `claude -p <prompt>` with `--permission-mode acceptEdits`, an allowed-tools list and `.mcp.json` (Playwright).
3. `guardProtected()`.
4. `git add -A` and commit with the stage message, if anything changed. The agent never commits.
5. If the PR already exists (`state.pushed`), push.
6. Update the checklist.

**Restart.** Actions → Factory → Run workflow with `issue` and `from`. Earlier stages are skipped, the existing checklist comment is reused, and later stages push as they go if the PR exists.

**Artifacts.** `factory-logs-<issue>`: one `.jsonl` transcript per stage.

## 4. Merging agent (`merging-agent.yml`)

**Trigger.** `push` to `main`, or `workflow_dispatch` with a `branch` input.

```mermaid
flowchart TD
    M[Push to main] --> L[list job]
    L -->|manual| ONE[the one branch given]
    L -->|automatic| Q[open, non-draft PRs with label 'factory' against main]
    ONE --> MX
    Q --> MX[matrix: one job per branch, fail-fast off]
    MX --> C{origin/main already an ancestor?}
    C -->|yes| SKIP[stop: nothing to do]
    C -->|no| SET[setup: scripts from main, gitleaks, npm ci, uv sync]
    SET --> MG[factory.mjs merge: Claude runs git merge origin/main]
    MG --> RES[resolve conflicts using both intents in docs/changes]
    RES --> CK[npm run check:quick, fix until green]
    CK --> PUSH[commit, guardProtected, push]
    PUSH --> ST[status 'factory / npm run check:quick' = success]
    ST --> CM[PR comment: merged main, checks pass]
```

- Drafts are skipped because they are still being built.
- Concurrency group `merging-agent-<branch>` with `cancel-in-progress`, so a newer push to `main` replaces a running update.
- The agent session is fresh (`merge.md`). Commit message: `Fix: after merging main`.
- The status is posted explicitly because pushes made with `GITHUB_TOKEN` do not trigger CI. This is what lets the PR show a passing check.
- Artifacts: `merging-agent-logs-<branch>-<attempt>`.

## 5. Review agent (`review.yml`)

**Trigger.** `pull_request` `opened` or `ready_for_review`.

**Guards (all must hold).** The PR is not a draft, comes from a branch in this repo (not a fork), and does not carry the `factory` label. Factory PRs are reviewed inside the factory instead.

```mermaid
flowchart TD
    O[PR opened or marked ready] --> G{non-draft, same repo, not 'factory'?}
    G -->|no| E[skip]
    G -->|yes| CO[checkout head SHA, read-only token]
    CO --> SC[scripts from default branch]
    SC --> RV[factory.mjs review-pr: reviewer subagent vs origin/base]
    RV --> RP[review-report.md]
    RP --> CMT[PR comment: 'Review agent:' + report]
```

- Permissions: `contents: read`, `pull-requests: write`. Tools: no Edit, so the agent can only write the report file.
- The reviewer reports findings by severity against `docs/REVIEW.md`; style is skipped.
- Artifacts: `review-logs-<pr>-<attempt>`.

## 6. How they fit together

```mermaid
flowchart LR
    I[Intent issue + 'factory'] --> F[Factory]
    F --> DPR[Draft PR]
    DPR --> FR[Review in factory]
    FR --> RDY[Ready PR]
    RDY --> HUM[Person reviews and merges]
    HUM --> MAIN[(main)]
    MAIN --> MA[Merging agent updates other open factory PRs]
    MAIN --> CI[CI] --> DEP[Deploy to Render]
    HP[Human-opened PR] --> RA[Review agent comment]
    MA -.updated branches.-> RDY
```

Life of a change: issue → factory branch and draft PR → second-agent review and fixes → ready PR → a person merges → merging agent brings every other open factory PR up to date → CI → Render deploy. The factory never merges: the final decision is always a person's.

## 7. Safeguards

- Only the repo owner can start the factory (label or manual run).
- Factory prompts and scripts always come from the default branch.
- Protected test file cannot change on a factory branch.
- Reviews run in a fresh session with a read-only or report-only toolset.
- Review agent ignores forks and factory PRs.
- Agents run `check:quick` only, never the e2e suite (slow runners).
- gitleaks pinned by SHA256; ruff and ty pinned to the CI versions.

## 8. Setup and operation

1. Add secret `CLAUDE_CODE_OAUTH_TOKEN` (`claude setup-token`).
2. Settings → Actions → General → allow Actions to create and approve pull requests.
3. Optional secret `RENDER_DEPLOY_HOOK_URL` for deploys.
4. Start: write an intent (`/create-intent`), open an issue titled `Intent: <name>`, add the label `factory`.
5. Restart a stopped run: Actions → Factory → Run workflow, set `issue` and `from`.
6. Update one branch by hand: Actions → Merging agent → Run workflow, set `branch`.
7. Read transcripts: download the `*-logs-*` artifact of the run.

## 9. Gaps and notes

- `factory.yml` uses Node 26 and `actions/checkout@v7`, while `ci.yml` uses Node 22 and checkout v4. Keep them deliberately aligned or note why they differ.
- The merging agent's status check relies on the agent's own run of `check:quick`; CI re-runs on the next normal push.
- `.mcp.json` is passed to the agents but is not part of `.github/factory/`, so it comes from the branch under work.
