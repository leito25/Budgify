# Plan: Finance Minigame

Read with [intent.md](./intent.md), [../../spec.md](../../spec.md) and [../../specs/financial-quest.md](../../specs/financial-quest.md). The spec already describes the finished change.

## Approach

- The backend owns the answers. It stores per-person progress in one new table, checks every answer, and returns the correct option only after a right answer or the second wrong attempt.
- The page checks what it can without the answers: the option is one of four, the challenge is the next unfinished one, no save is already in flight. It takes correctness from the backend.
- The score and bar are calculated from the finished challenges, never sent by the browser as a number.
- The challenge text (questions, options, explanations) lives in the English and Spanish translations. The backend holds only the correct option for each challenge number.
- The new UI goes in `src/quest/`, not into `src/App.tsx`, which is already 2,741 lines and subject to complexity checks. `App.tsx` gets only the wiring.
- No new dependencies.

## Files that change

### Backend (`api/`)

- `api/shared/tables.py`: add `challenge_progress` with `person_id` (foreign key to `people`), `challenge_number`, `wrong_attempts`, `finished`, `revealed`, `finished_at` and `is_sample`. The primary key is `(person_id, challenge_number)`.
- `api/migrations/m0002_create_challenge_progress.py` (new) and `api/migrations/__init__.py`: a migration that creates only the new table. Existing databases get no rows, so everyone starts at 0. `m0001` calls `metadata.create_all`, so a fresh database would already have the table. `m0002` must create it only if missing.
- `api/challenges.py` (new): the correct option for challenges 1 to 10 and the pure rules: next unfinished challenge, apply an answer, two-attempt reveal, finished challenges are immutable. A top-level feature module like `api/search.py`, so `api/shared/` never imports it.
- `api/routes/challenges.py` (new): `GET /api/challenges` returns the signed-in person's progress. `POST /api/challenges/{number}/answer` takes `{ "option": "a" | "b" | "c" | "d" }`. The person always comes from the token. It answers 404 for a number outside 1 to 10, 409 for a challenge that is not the next unfinished one, and 422 for a bad option.
- `api/shared/schemas.py`: request and response models. The response carries `correctOption` and `explanation key` only when the answer was right or revealed.
- `api/shared/queries.py`: read and upsert helpers for the table.
- `api/sample_data.py` and `scripts/seed.py` / `scripts/empty.py` (new): write and remove sample progress, and remove the other sample records. `is_sample` marks sample progress so `empty` never removes a real person's progress.
- `package.json`: add `seed` and `empty` scripts. They do not exist today, only `reset` does.
- `tests/e2e/server.py`: only if the e2e tests need a second person or preset progress.

### Frontend shared code (`shared/`)

- `shared/domain/challenges.ts` (new): types, the score (count finished), the bar fraction, the next unfinished challenge, the CTA label state (0, 1 to 9, 10), and the checks the page makes before it saves.
- `shared/domain/types.ts`: export the progress types.
- `shared/api/challenge-store.ts` and `shared/api/use-challenge-progress.ts` (new): a client over `ApiClient`, and a hook that loads progress fresh each time it is needed, reports a failed save, and never shows progress from before a load. Modelled on `business-store.ts` and `use-business-data.ts`.
- `shared/i18n/en.ts`, `shared/i18n/es.ts`: 10 challenges of question, four options and explanation, plus the widget, bar, CTA, feedback and error labels. Quest-file maths such as `$24\%$` becomes plain text, and money shows with its currency.

### Frontend feature (`src/`)

- `src/quest/ChallengePanel.tsx` (new): the question, options, retry and reveal feedback, continue button, and the finished-challenge review.
- `src/quest/ProgressBar.tsx` and `src/quest/ScoreWidget.tsx` (new): the Crisis to Success bar, and the Dashboard widget with its CTA.
- `src/quest/quest.css` (new): vivid styles from the brand skill in both themes.
- `src/App.tsx`: render `ScoreWidget` on the Dashboard, next to the existing `quest-promo` section. Render `ChallengePanel` in `QuestPage` below the existing scenario, and open it at the next unfinished challenge when the CTA is used. Add the hook at the right level. Keep these edits small.
- `src/quest/engine.ts`: unchanged. It stays the scenario engine and does not know about the challenges. Its `completedChallengeIds` and "challenges" naming collide with the new feature, so new names say "Money Mastery".

### Tests

- Unit and API tests are listed under Proof.
- `tests/unit/fake-backend.ts`: add the challenge routes to the fake.
- `tests/unit/layout.test.ts`, `tests/api/test_layout.py`: list the new files in their folders and modules.
- `tests/api/test_migrations.py`: add `m0002`.

### Docs

- `docs/TechStack.md`: the Financial Quest line is out of date ("3-5 challenges", progress in IndexedDB). Update it and the persistence and API lines.
- `docs/Status.md`: add the change and the Supabase steps for clearing sample progress. `docs/STATUS.md` does not exist; the file is `docs/Status.md`.
- `docs/spec.md` and `docs/specs/`: already updated. Adjust only if the build differs.

## Order of work

Tests come first in each step, and each step ends with `npm run check:quick` green.

1. **Table and migration.** Add the table and `m0002`. Test a fresh database, an existing database with `m0001` applied, and a second run.
2. **Rules.** Write `api/challenges.py` with its tests: a right answer, a first wrong answer, a second wrong answer that reveals, order, and finished challenges staying finished.
3. **Routes.** Add the schemas, queries and routes, then the API tests: auth, order, ranges, two people, no early leak of the answer.
4. **Seed and empty.** Add the scripts and their tests, covering sample progress only, a confirmation flag, and real progress left alone.
5. **Frontend domain.** Add `shared/domain/challenges.ts` with its tests, then the store and hook against the fake backend.
6. **Content.** Add the English and Spanish challenge text and labels. The existing i18n test already checks both languages have the same keys.
7. **Components.** Build the bar, widget and panel with their component tests, then `quest.css`. Check contrast and keyboard use in Light and Dark.
8. **Wiring.** Add the Dashboard widget and the CTA, and the panel in the Quest tab, in `App.tsx`.
9. **End-to-end tests.** Play all 10 challenges, reveal after two wrong attempts, persistence after reload, a second person, both workspaces, Spanish, and an accessibility scan.
10. **Docs.** Update `TechStack.md` and `Status.md`.
11. **Build.** Run `npm run check` (format, lint, complexity, types, secrets, unit and e2e tests), then `npm run build`. Fix anything they report.

`ui-check`, the review, and `docs/IMPROVE.md` follow the build and are not part of this plan.

## Risks

- **Spec conflicts with the architecture.** Personal progress now needs the server and sign-in. If the server is slow or down, Personal's challenges don't work while the rest of Personal does. The panel must show a clear "could not reach the server" state and never fake a result.
- **Answers in the page.** The spec says the backend holds the correct answers. The page therefore can't check correctness itself, only the shape and order of a request. This is the reading of "both validate" that I used. If you want the page to also know the answers, it contradicts the no-early-reveal rule.
- **Answer leaks.** The correct option must not appear in the progress read, the first wrong answer's response, or any error body. A test covers each.
- **Races.** A double click or two tabs can send the same answer twice. The backend must make the attempt count atomic, so two wrong answers in flight can't skip the reveal or count three, and a second request on a finished challenge must not change it. The page ignores clicks while a save is in flight.
- **Open decision: revealed counts as finished.** The spec counts a revealed challenge as finished, but intent criterion 3 says "correctly answered". Confirm before step 2, because it is in the rules and the test data.
- **Seed and empty.** The scripts don't exist, and "demo accounts" are real Supabase people who only appear in `people` after they sign in. `seed` therefore needs the emails given on the command line and skips unknown ones. `empty` deletes data on a real database, so it needs an explicit flag, must read `DATABASE_URL` from `.env`, and must only touch rows marked as sample or sample ids (`business-*`). I'll confirm this scope before step 4, because it is the part of the plan most likely to differ from what you expect.
- **Speed.** Unit tests must each run in under a second. Vitest's `testTimeout` is 1,000 ms and `tests/api/conftest.py` fails a test over 1 s of CPU. Tests use in-memory SQLite, fixed time and the fake backend, and no component test renders all of `App`. `app.test.tsx` renders the app, so adding the widget there must not push it over.
- **`App.tsx` size.** Complexity and size checks may fail if too much is added. The plan keeps the edits to a few lines for that reason.
- **Translations.** Twenty long strings per language, in quiz English and Spanish, are easy to get wrong. The quest file's difficulty order and its tone need a read-through. The brand skill bans exclamation marks, and the quest file's "Game Tip" text may contain them.
- **Currency in questions.** The quest file's amounts are in dollars, but workspaces use COP or USD and conversion is for balances, not quiz text. The questions use fixed USD amounts written with the currency. They do not convert.
- **Existing Quest naming.** The existing scenario already has "challenges" and a `completedChallengeIds` field. Reusing the word in labels could confuse people, so visible labels say "Money Mastery".
- **Brand.** Raspberry for wrong and Sea Green for right must not be the only signal. Marigold and Sea Green need darkened shades for small text on light backgrounds. Check both themes.

## Proof

All of these run under `npm test`, and `npm run check` must pass.

### Unit tests: backend (pytest, under 1 s each)

- `tests/api/test_challenges.py`:
  - Progress starts at 0 with no rows.
  - A right answer finishes the challenge and returns the explanation.
  - A first wrong answer counts one attempt, does not finish, and does not include the correct option.
  - A second wrong answer reveals the correct option, finishes the challenge and marks it revealed.
  - A third request on a finished challenge changes nothing.
  - Challenges must go in order: a skipped challenge gives 409 and challenge 0 or 11 gives 404.
  - A bad option gives 422.
  - A signed-out request gives 401.
  - Two people have separate progress, and a person can't read or write another's.
  - The person comes from the token, ignoring any id in the body.
  - Progress is the same read from Personal and Small Business.
- `tests/api/test_migrations.py`: `m0002` on a fresh database, on one at `m0001`, and run twice. Existing rows are untouched.
- `tests/api/test_sample_data.py` (or a new file): `seed` adds sample progress for given people and skips unknown emails. `empty` removes sample progress and sample records and leaves real progress alone, and refuses to run without its flag.
- `tests/api/test_layout.py`: `api.challenges` is a feature module and `api/shared/` doesn't import it.

### Unit tests: frontend (vitest, under 1 s each)

- `tests/unit/challenges.test.ts`: score and bar from finished challenges, the next unfinished challenge, CTA state at 0, 1, 9 and 10, the page's checks (bad option, wrong challenge, a save in flight), and that wrong attempts never lower the score.
- `tests/unit/challenge-store.test.ts`: the client and hook against the fake backend. Progress loads fresh, a failed save is reported, and nothing is shown before a load.
- `tests/unit/challenge-panel.test.tsx`: one wrong answer allows a retry, two reveal the answer and explanation, a right answer shows the explanation, continue moves on, the result is shown in text and not only color, and the panel works with the keyboard. A save failure and an unreachable server both show a message and keep progress unchanged.
- `tests/unit/score-widget.test.tsx`: the "X/10" count, the bar, the three CTA labels, and the CTA opening the Quest tab.
- `tests/unit/i18n.test.ts`: the existing key parity test covers the new text. Add a check that all 10 challenges have a question, four options and an explanation in both languages.
- `tests/unit/layout.test.ts`: the new files are in the allowed folders.
- `tests/unit/app.test.tsx`: the existing tests still pass with the widget on the Dashboard.

### End-to-end tests (Playwright)

- `tests/e2e/challenges.spec.ts`:
  - The Dashboard shows "0/10", "Crisis" and "Start the challenges", and the CTA opens the Financial Quest tab at challenge 1.
  - Play all 10 challenges in order with right answers. The bar and "X/10" update after each, the Dashboard widget ends at "10/10" and "Success", and the CTA reads "Review the challenges".
  - A wrong answer then a right one finishes with no loss of score. Two wrong answers reveal the correct answer and explanation and allow continuing.
  - Progress survives a reload and a new sign-in.
  - A second person starts at 0 and does not see the first person's progress.
  - The same progress shows in Personal and in Small Business.
  - The page works in Spanish.
  - An axe accessibility scan of the Quest tab and the Dashboard widget passes in Light and Dark, and the browser shows no console errors.
  - When the server fails, the page says so and progress is not shown as saved.

### Final check

- `npm run check` passes (format, lint, complexity, types, secret scan, all tests), and `npm run build` succeeds.
