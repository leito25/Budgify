# Review of `dark-mode-input-borders` against `main`

**No Important findings. There are two nits, both about documentation and scope, and neither blocks the merge.**

Reviewed: the merge-base diff `main...HEAD` (merge base `2b72632`, 5 commits, 13 files). There are no staged or unstaged changes, so both findings come from committed changes.

## Important

None.

## Nit

1. **`/home/runner/work/Budgify/Budgify/docs/Status.md:106` says the browser check was not run, but it was.**
   - **Impact:** the status record is out of date and contradicts `docs/changes/dark-mode-input-borders/ui-check.md`, added in the later commit `4589e5d`. That file reports a signed-in `ui-check` run.
   - **Explanation:** the line was written in the Build commit (`79cc4a4`) and not updated after the Test stage. It should say that the UI check ran, with colors judged by eye and not measured, and that the end-to-end tests did not run. I rated this a nit rather than a breach of the AGENTS.md reporting rule because it understates what was checked.

2. **`/home/runner/work/Budgify/Budgify/docs/changes/dark-mode-input-borders/ui-check.md:1` is not listed in the plan.**
   - **Impact:** the scope pass in `docs/REVIEW.md` asks for every file to be explained by the intent, spec or plan, and none of them explains this one.
   - **Explanation:** `.github/factory/5-test.md` tells the Test stage to write this file, so it is expected output. A line in the plan's "Files that change" table would close the gap; I do not suggest removing the file.

## Passes

- **Bugs:** none found.
  - The `select`, `input` and `textarea` elements found in `src/` and `shared/` are reached by the updated rules.
  - The hover, focus and invalid rule restores `--control-border`, which stays transparent in light mode.
  - The light-mode fills fall back to their previous values.
  - The print reset restores each field's own fill.
- **Security:** no findings. The change is CSS, documentation and two test assertions.
- **Matches spec and plan:** the planned changes are all present. `#252f31` and `#5b756b` are each defined only once in code, in `shared/styles/tokens.css`.
- **Spec drift:** none found.
- **Scope:** apart from nit 2, every file is explained by the intent or plan. No test configuration changed.
- **Coding standards:** no findings.
- **Async state and database locking:** not applicable, as no logic or data access changed.
- **Tests:** the two edited assertions in `tests/e2e/app.spec.ts` now measure field fill against the surface behind it, as the plan and intent describe. No test checks the `#252f31` resting border or light-mode appearance, which the intent excludes on purpose.

## Known limitation of the design (not a finding)

On the new fill, the `#5E8A77` hover and error border is faint, about 1.3:1. The error border does differ clearly from the dark resting border, and error text is also shown. The plan records this risk and the intent keeps those colors. The owner may still want to look at success criterion 6 on screen before merging.

## Limitations

- I am read-only, so I ran no tests, checks, build or browser session.
- `npm run check` (intent success criterion 1) and the end-to-end tests, including the two edited assertions, are unverified. `docs/Status.md` says `npm run check:quick` was run; I did not confirm the result.
- Contrast figures are hand calculations from the hex values, not rendered measurements. Fill against panel is about 3.3:1, fill against page about 3.8:1, and Mint Frost text on the fill about 4.8:1.
- Browser autofill, open select lists, date pickers and the Spanish UI were not checked.
