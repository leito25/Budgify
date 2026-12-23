---
name: build-feature
description: Build a change from a short description or intent, following AGENTS.md, asking about the intent first, then run the checks and open a pull request. Use when the user types /build-feature, or asks to add or change something and wants a pull request at the end. Works from Claude mobile and cloud sessions.
---

# Build a feature and open a pull request

The request is the text given with the skill: what to add or change, and how it should behave. If it is empty, ask for it and show the template.

## Request template

> Add/change **[what]** on **[page]**, following AGENTS.md and the docs in `docs/specs/`.
>
> It **[does what, including data copied or colors and values used]**, and **[what opens or changes next]**.
>
> **[Links between records, limits, what happens the second time, what must not change.]**
>
> Run `npm run check:quick` before you finish, then open a pull request.

Example:

> Add a Create invoice button to accept quotes, following AGENTS.md and the docs in `docs/specs/`.
>
> The button makes a draft invoice on the quote's deal, with the quote's lines, quantities, prices and Bill to, and opens it.
>
> The quote then links to its invoice, and the invoice links back. Each quote can make only one invoice. After that, the button opens the invoice.
>
> Run `npm run check:quick` before you finish, then open a pull request.

The user does not need to repeat the last two instructions; the steps below always apply them.

## Steps

1. **Read** `AGENTS.md`, `docs/spec.md`, the related files in `docs/specs/` and, for user-facing work, the `brand` skill. Then read the code the change touches. If something the request relies on does not exist (a page, record or field), say so and ask before building it.
2. **Interview** (below). Do not edit files before it is settled.
3. **Branch** from an up-to-date `main` with a short kebab-case name. In a cloud session that already has its own branch, use that one.
4. **Plan.** For anything larger than a small fix, write `docs/changes/<branch name>/intent.md` (structure in the `create-intent` skill) and `plan.md` (files, order of work, risks, proof). Record the interview answers in the intent.
5. **Build** following `docs/STANDARDS.md`, with the tests the plan's Proof section lists. Update `docs/spec.md`, `docs/specs/` and the brand skill if the change makes them wrong.
6. **Check.** Run `npm run check:quick` and fix failures until it passes. For UI changes, also run the end-to-end tests and the `ui-check` subagent where the environment allows.
7. **Review** with the `reviewer` subagent and fix the Important findings. Then run the check again.
8. **Record** the work in `docs/Status.md`.
9. **Commit, push and open a pull request** against `main`. Invoking this skill is the request to do these. Stage only this change's files. Never merge and never force-push.
10. **Report** the pull request link, what was decided for the user, and anything that failed or was not run.

## Interview

Ask only what changes the result and that the request, spec and code cannot settle. A complete request needs no questions.

- Always ask when the request conflicts with `docs/spec.md`, `docs/specs/` or the brand skill, including contrast rules. Name both sides and recommend one.
- Then check for gaps: affected pages, workspaces and light or dark mode; exact values and rules; stored data; what is out of scope; how success is judged.
- Use `AskUserQuestion`: up to 4 short questions a round, recommended option first. The user may be on a phone, so each question must make sense on its own. Ask a second round only if the answers open new gaps.
- If nobody can answer, decide as `AGENTS.md` says and record it under "Decisions" in the intent.

## Pull request description

Plain business English: what changes for the user, decisions made, checks run with results, and what was not run.

## When a tool is missing

- Cloud sessions may need `npm ci` and `uv sync` first. If `ruff`, `ty`, `gitleaks` or the Playwright browsers cannot be installed, run what you can and list the rest as not run. Never report that as a pass.
- If no pull request tool is available, push the branch and give the link `https://github.com/leito25/Budgify/compare/main...<branch>?expand=1` with the title and description to paste. Say that the pull request is not open yet.
