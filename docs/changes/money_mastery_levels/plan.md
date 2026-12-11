# Plan: money mastery levels

Follows [intent.md](./intent.md) and the specs. No new dependencies and no database migration.

## Files that change

### New

- `src/quest/MasteryPath.tsx`: the 5-level path. One section per level with a heading and milestone marker, and an ordered list of two step buttons. It replaces `ChallengeNav` and the progress bar.

### Changed

- `shared/domain/challenges.ts`: add `LEVEL_COUNT`, a function that groups the loaded entries into levels with a state for each level and step, and the current level (5 when all are finished). Remove `barFraction`.
- `shared/api/use-challenge-progress.ts`: take the active workspace as a reload trigger. A save that resolves after the workspace changed is ignored and progress is loaded again, so the saved answer still shows.
- `src/quest/ChallengePanel.tsx`: becomes the whole page, with an `h1` "Money Mastery", the path and the challenge card. A request for a locked challenge shows the current one.
- `src/quest/ScoreWidget.tsx`: current level (or "Level 5, complete"), "X/10" and the button. No bar.
- `src/quest/quest.css`: styles for the path and step states, using theme tokens, solid colors and a 3:1 ring. Remove the bar styles.
- `src/App.tsx`: remove the scenario page, `chooseGame` and `restartGame`; pass the workspace to the hook; clear the selected challenge on leaving the page and on sign-out.
- `shared/domain/types.ts`: remove `GameProgress`.
- `shared/storage/model.ts`: remove `gameProgress`; schema 6.
- `shared/storage/repository.ts`: migration 5 to 6 deletes `gameProgress`, and the same key is removed from older migration backups. Everything else in them stays.
- `shared/storage/seed.ts`: remove `gameProgress`.
- `shared/styles/global.css`: remove `.quest-card`, `.choice-*` and `.challenge*` rules. `.quest-promo` and `.quest-icon` stay for the tips card.
- `shared/i18n/en.ts`, `es.ts`: `nav.quest` reads "Money Mastery" in both. Delete the scenario keys (`quest.title` to `quest.restart`) and the `crisis`, `success` and `barLabel` keys. Use the level keys already there; add any new ones under the "Money mastery levels" comment.
- `README.md`, `docs/TechStack.md`: remove the scenario game and the bar, describe schema 6, and correct the seed command to `npm run seed -- --email <email>`.
- `docs/Status.md`: record the build.
- Tests, listed under Proof.

### Deleted

- `src/quest/QuestPage.tsx`, `src/quest/engine.ts`, `src/quest/ProgressBar.tsx`, `tests/unit/game.test.ts`.

### Unchanged

- `api/`, including `challenges.py`, `routes/challenges.py` and seeding. The API already refuses a locked challenge.
- The `src/quest/` folder, the `#quest` address, the `quest.*` translation keys (the API returns them) and `financial-quest.md` keep their names. Only visible text drops "Financial Quest".

## Order of work

Each step ends with `npm run check:quick` passing.

1. **Remove the scenario game.** Delete its page, engine, app wiring, types, styles, translations and tests. Rename the tab. Add the schema 6 migration and its tests.
2. **Level rules.** Add the grouping functions to `shared/domain/challenges.ts` with tests.
3. **Path.** Build `MasteryPath`, move the page to it, and add the styles.
4. **Dashboard widget.** Show the level, then delete `ProgressBar` and the bar's text and styles.
5. **Late saves.** Add the workspace trigger to the hook with its test.
6. **End-to-end tests.** Update them for the new name and path.
7. **Docs and build.** Update the README, TechStack and Status. Run `npm run check` and `npm run build`.

## Risks

- **Personal data in the migration.** A wrong migration would put people into recovery. The test loads a full schema 5 state and compares loans, income and payments exactly.
- **Rewriting backups.** Removing `gameProgress` from backups touches the safety copy. Change only that key, and only after the migrated state is saved. A failed cleanup must not block the app from loading.
- **No going back.** An older build refuses schema 6 data, so a rollback after release would need a fix forward.
- **Locked steps and the keyboard.** A `disabled` button is skipped by Tab. Locked steps use `aria-disabled` and ignore clicks, so they stay reachable and are announced as locked.
- **Late saves and reloading.** A reload on workspace change briefly shows "Loading". A reload that starts while a save is still pending can return old progress, so the hook reloads again when that save resolves.
- **Parallel branches.** `loans_and_income_report` and `session_workspace_lock` are open in other worktrees and may touch `App.tsx`, the translations, end-to-end tests and docs. Keep edits there narrow. If the workspace lock merges first, the end-to-end test that switches workspace needs to sign out instead.
- **Unit test time.** The intent requires under 1 second per test, but the configured timeout is 5 seconds, and app tests have run close to 1 second under load. Check the reported durations.
- **Contrast.** Sea Green and Marigold are below 3:1 on white. The automated scan does not check ring contrast, so a test measures it.
- **Sample progress.** Seeding refuses an account with settings unless `--force` is added, which replaces them. This change leaves that as it is.

## Proof

### Unit tests

- `challenges.test.ts`: levels for 0, 1, 2, 4, 9 and 10 finished (4 gives Level 3, challenge 5); step and level states; a revealed challenge counts as finished.
- `challenge-panel.test.tsx`: five level headings; each state has its own label and icon; `aria-current` on the shown step; a locked step is focusable, `aria-disabled` and does nothing; a locked selection shows the current challenge; finishing a level's second challenge unlocks the next level; a failed save unlocks nothing. Existing answering tests stay.
- `score-widget.test.tsx`: level and "X/10" at 0, 4 and 10; no progress bar; button labels and target unchanged.
- `challenge-store.test.tsx`: a save that resolves after a sign-out, a workspace change or a reload is ignored; after a workspace change the progress is loaded again.
- `storage.test.ts`: schema 5 to 6 removes `gameProgress` and keeps all else; older backups lose only that key; older migrations end at 6.
- `app.test.tsx`: remove the scenario test; update the sign-out test for the new heading; the selected challenge does not carry over to the next sign-in.
- `i18n.test.ts`: existing parity check, plus level labels in both languages.
- `tests/api/test_challenges.py`: with 4 finished, challenge 5 is accepted and challenges 6 and 7 return 409 and write nothing.

### End-to-end tests

- `challenges.spec.ts`:
  - the widget shows the level and "X/10" and opens the path at the current step;
  - playing all 10 completes each level in turn and ends at "Level 5, complete";
  - a locked step cannot be opened by click or keyboard;
  - keyboard movement through the path;
  - axe scan of the page and widget in Light and Dark, and step ring contrast of at least 3:1;
  - no horizontal overflow at 320px;
  - Spanish level labels;
  - the existing two-attempt, reload, two-people and server-failure tests, using levels in place of the bar.
- `app.spec.ts`: remove the scenario test; rename the tab in the accessibility sweep; saved scenario progress is gone after reload while Personal loans remain.
- `settings.spec.ts`, `sign-in.spec.ts`: no change expected, since `#quest` stays.

### Final checks

- `npm run check` and `npm run build` pass.
- Every unit test is under 1 second in `npx vitest run --reporter=verbose` and `uv run pytest --durations=10`.
- A search of `src/`, `shared/` and `tests/` finds no scenario engine, Crisis bar or visible "Financial Quest" text. `gameProgress` appears only in the migration and its tests.

### Tooling changes outside the feature

- `.mcp.json` configures the Playwright MCP server that the `ui-check` subagent needs; the version is pinned.
- `tests/e2e/search.spec.ts`: the Firefox axe scan of the phone-width search test now covers only `.search-box`, because scanning the whole page crashed Firefox in three changes. It passed 8 of 8 runs with no retries.
- The screenshot test in `tests/e2e/app.spec.ts` now writes to the ignored `test-results/` folder, so a run no longer rewrites `docs/changes/dark-mode/*.png`.
