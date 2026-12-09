# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Compare this change's review findings, corrections and check failures with earlier evidence; identify mistakes that have happened at least twice. Earlier changes' folders are off limits, so use `docs/Status.md`, `docs/REVIEW.md` and `git log` as the evidence. Start from the reviewer's Important findings: Status.md's "review fixes" lines name the earlier ones.
2. For a repeated mistake, add an automated check if practical. Otherwise, update AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md. If the rule already exists, explain how to catch it in docs/REVIEW.md rather than duplicating it.
3. Remove guidance made obsolete by the changes.
4. Run the full check and record the result in docs/Status.md, including unit, backend and end-to-end counts and expected skips. Then run `git status`: restore tracked files the tests rewrote (the screenshot test now writes to the test output folder; it rewrites `docs/changes/dark-mode/*.png` only with `UPDATE_SCREENSHOTS=1`; if they changed anyway, `git restore --source=main -- <file>` restores them without staging) so only intended changes remain. Write edited source files with LF line endings, or the format check fails. After editing the docs, run `npx prettier --check` on the docs you changed, because the check ran before the docs were edited. If a check fails on a test the change does not touch, rerun that test alone and the full check again, and record each failure and rerun; never report a run that did not pass as clean.
   Also run `git diff --stat main...HEAD` and revert or explain any file outside the change's scope. A flake that has appeared in two changes is a fix to make, so note it in `docs/Status.md` as one.
5. Report gitleaks findings and other tool failures or warnings, with actionable details; never expose secrets.
   Also check `git diff main...HEAD -- playwright.config.ts` and other test config for unexplained changes such as added retries.
6. As the last step, improve this checklist using what was learned. Make doc edits before the full check, so the check covers them, and list in Status.md any file you could not restore or explain.
