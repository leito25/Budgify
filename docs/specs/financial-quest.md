# Money Mastery challenges

This area covers the Money Mastery tab, its 10 challenges and 5-level path, the score, and the widget and call to action on the Dashboard. The rest of the product is in [spec.md](../spec.md).

## Where it lives

- Money Mastery has its own tab, and the tab and page heading read "Money Mastery". It is the only learning experience: there is no scenario game, and no scenario progress is kept in the browser.
- The Dashboard is the page the app opens on. It shows a Money Mastery widget and a call to action, and the tips card's link reads "Money Mastery".

## The challenges

- There are 10 multiple-choice challenges, taken from `moneymastery/money_mastery_credit_loans_quest.md`. Each has a question, four options, one correct answer, and a short explanation.
- They are played in a fixed order, from easiest to hardest, as listed in the quest file. The quest file calls each question a "level"; in the app a level is a pair of challenges.
- The next challenge unlocks when the current one is finished. A finished challenge can be read again but does not change the score.
- The challenge text is available in English and Spanish, like the rest of the UI. Amounts in questions are shown with their currency.
- There are no more than these 10 challenges, and no experience points, streaks, lives or leaderboards.

## Answering

- Wrong answers never cost points and never lower the score or the level.
- After a wrong answer the person is told it was not correct and can try again.
- After the second wrong answer on the same challenge, the app shows the correct answer and a short explanation. The person can then continue to the next challenge.
- After a right answer the app shows the explanation and the person can continue.
- Wrong attempts are counted per challenge. Nothing else depends on how many attempts it took.
- The result is shown in text and with an icon, not by color alone. Options, feedback and the continue button work with the keyboard, and feedback is announced to screen readers.

## Levels and path

- The score is the number of challenges finished, out of 10, shown as "X/10". A challenge is finished when it is answered correctly or when its answer has been revealed after two wrong attempts.
- The challenges form 5 levels of 2: Level 1 (1–2), Level 2 (3–4), Level 3 (5–6), Level 4 (7–8) and Level 5 (9–10). Finishing both challenges completes the level and unlocks the next one.
- The path is a winding or stepped vertical line of steps grouped by level. It reflows on phone widths and every step can be reached with the keyboard.
- Each level has a heading with its number and a milestone marker that shows whether the level is complete, current or locked.
- The current level is the one holding the next unfinished challenge. When all 10 are finished, every level is complete and the app shows Level 5, complete.
- Each step is completed, current or locked. The three differ by icon, label and accessibility state, not by color alone. A locked step cannot be opened, and a locked level has only locked steps.
- Selecting a completed or current step shows its challenge. A completed challenge is read-only.
- The app opens the path at the current step. At 10 finished it opens at challenge 1.
- Which steps are open follows the progress the server returned. The page never unlocks a step before the server has saved the answer that unlocks it.
- A new person starts at 0, on Level 1. Existing progress carries over unchanged: for example, 4 finished challenges means Level 3, challenge 5.

## Dashboard widget and call to action

- The widget shows the current level and the score as "X/10".
- The call to action is a Sea Green button with Midnight text. It reads "Start the challenges" at 0, "Continue the challenges" from 1 to 9, and "Review the challenges" at 10. It opens the Money Mastery path at the person's next unfinished challenge.
- The widget and call to action look the same in Personal and Small Business.

## Who has progress

- Every person who signs in has their own progress, in Personal and in Small Business. Progress is never shared. A teammate cannot see or change another person's progress, and there is no leaderboard or sharing.
- The progress belongs to the signed-in person, not to a workspace. Opening Personal and Small Business shows the same progress. The backend takes the person from the sign-in token, never from the request body or URL.

## Storage and checking

- Progress is stored in the database through the app's API, for Personal as well as Small Business. This is the one part of Personal that is not local to the browser. See [sign-in-and-sharing.md](./sign-in-and-sharing.md).
- Progress needs an internet connection, in both workspaces. Without one the challenges cannot be answered, and the app says so rather than showing progress that was not saved. A failed save is reported.
- For each challenge the database holds the person, the challenge, the number of wrong attempts, whether it is finished, whether the answer was revealed, and when it was finished.
- The backend checks every submitted answer. The correct answers are held by the backend, and a person gets the correct answer and explanation only after answering correctly or after the second wrong attempt.
- The backend only accepts a challenge that is the next unfinished one or one already finished. It does not accept a skipped challenge, a challenge number outside 1 to 10, or a repeated answer that would change a finished challenge.
- The score and the levels are worked out from the stored finished challenges. The browser never sends a score or a level, and neither is stored separately.
- A save that finishes after a sign-out, a workspace change or a reload is ignored by the page.
- The page also checks each answer and each step before it asks to save, and shows the backend's answer when the two differ.

## Sample data

- Progress saved before levels existed is used as it is. No database change is needed.
- A person with no rows starts at 0.
- `npm run seed -- --email <email>` adds 3 finished sample challenges for an account that has signed in and has no progress, so the path shows Level 1 complete, Level 2 current at challenge 4, and Levels 3 to 5 locked. Like the rest of that command, it refuses an account that already has settings unless `--force` is added, which replaces the settings and their history. `npm run empty` removes the sample progress along with the other sample records. The steps in `docs/Status.md` for clearing sample data in Supabase cover it as well.
- Reset in the browser, offered only in a Personal session, clears the local Personal data and settings only. It does not change progress stored in the database.

## Look

- The look follows the [brand skill](../../.github/skills/brand/SKILL.md): Instrument Sans for text, JetBrains Mono for the score and the "X/10" count, and the brand colors on white panels in Light mode and Pine Shadow panels in Dark mode. Panels are rounded with no outline.
- Completed steps are Sea Green with a check icon. The current step is Marigold with a play icon and is larger than the others. Locked steps use the muted surface color with a lock icon. Each has a ring or edge that stands out from the panel at 3:1, because Sea Green and Marigold alone do not on white.
- The path uses solid colors, with no gradient fills.
- Raspberry marks wrong answers and Sea Green marks right ones, each with an icon and words.
- Text on the bright colors is Midnight, except on Cerulean and Raspberry, where it is white. Normal text meets 4.5:1 contrast and the path steps and option controls meet 3:1, in both modes.
- Level labels, milestones and statuses are in English and Spanish. Labels are short and in plain business English, with no exclamation marks.

## Verification

- Every unit test, existing and new, finishes in under a second on a developer's computer, so CI on a slower machine stays within limits.
- Tests cover the two-attempt rule, the order of challenges, the grouping into levels, existing progress mapping to the right level, locked steps in the page and the API, accessibility in Light and Dark, English and Spanish text parity, the checks in the backend and in the page, separate progress for two people, and the Dashboard widget and call to action. They use the test sign-in and a SQLite database, and never contact Supabase.
- `npm run check` passes.
