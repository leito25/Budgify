---
name: create-intent
description: Draft the text of an intent for a new Budgify change, following the project's intent structure. Output only; writes nothing to the repo. Use when the user types /create-intent or asks for an intent.
---

# Create an intent

Draft an `intent.md` for the change the user describes and **show it as text in the reply**.

**Output only. Do not create, edit or save any file or folder in the repo.** The user copies the text where they want it.

## Before writing

1. Read `docs/spec.md` so the intent matches the product as it exists today.
2. Do not read other change folders. Do not ask for a branch name.
3. Interview the user before drafting (see below). Do not invent content.

## Interview

Always interview whoever triggers the skill, even when they gave a description. Skip a question only if their request already answers it clearly. Use AskUserQuestion, up to 4 questions per round, with short options and a recommended first option where there is a sensible default. Run a second round if answers open new gaps. Keep it to what changes the intent.

Questions to cover:

1. **Problem and who feels it:** What is wrong or missing today, and for whom (individual, small business, both)?
2. **Outcome:** What should the person see or be able to do afterward? Which pages, workspaces (Personal, Small Business, both) and modes (light, dark, both) are affected?
3. **Exact values and rules:** Any exact numbers, colors, formulas, states, limits or wording that must be met?
4. **Data and integrity:** Does it touch stored data, the backend, or what is saved per account? What must never be changed or lost?
5. **UI and accessibility:** Must it follow the app design in light and dark? Any contrast, keyboard or language (English and Spanish) needs?
6. **Tests and checks:** Any named test file, check or performance limit? Anything later changes must not edit?
7. **Dependencies:** Is a new dependency acceptable, or none?
8. **Out of scope:** What tempting related things should this change not do?
9. **Success:** How will you know it worked? Anything on screen to compare against?
10. **Conflicts:** If the request conflicts with `docs/spec.md` (for example contrast rules), ask which way to resolve it instead of deciding silently.

Ask the most relevant questions first (usually 1, 2, 3, 8), then the rest only if they apply.

## Structure

Use exactly these sections, in this order. Title: `# Intent: <short name of the change>`.

### `## Problem`

One short paragraph. What is missing or broken today and who feels it. No solution here.

### `## Proposed outcome`

One to three paragraphs. What the app does once the change ships, in plain product language: what the user can do or see, which events or pages are involved, and what the backend provides for later work. Describe the result, not the implementation steps.

### `## Constraints`

A bullet list of the rules the build must obey. Each bullet is one concrete, checkable rule. Cover, where they apply:

- Exact behavior and data rules (amounts, dates, accounts, formulas, states)
- Integrity rules (what is never changed or deleted, what happens in one transaction, what is recorded and by whom)
- Named test files or checks, and who may not edit them later
- UI rules (follows the app design, light and dark mode, placeholder text says plainly what it will show)
- Performance limits for tests (for example, every unit test under a second)
- Dependencies (none new unless the plan makes the case)

### `## Not in this change`

A bullet list of tempting things that are deliberately out of scope, so the plan does not drift.

### `## Success criteria`

A numbered list. Each item is a pass/fail statement someone can verify. Always include `npm run check passes` as item 1. Then one item per behavior, data consistency, cross-check against existing screens, and visible UI result.

## Style

- Plain, direct sentences. No filler, no implementation detail (file-by-file steps belong in `plan.md`).
- Constraints and success criteria must be testable; avoid words like "good", "fast", "nice".
- Keep the whole file short enough to read in two minutes.

## After writing

Give the intent in one markdown block, then list any assumptions you made and any unresolved conflicts. Do not write `plan.md`.
