# Intent: money mastery levels

## Problem

The Financial Quest area currently holds two separate experiences: a local resource-management scenario game and the 10 server-backed Money Mastery challenges. Having both adds clutter, and Money Mastery's current Crisis-to-Success bar does not give users a clear, engaging sense of step-by-step level progression.

## Proposed outcome

Remove the Financial Quest resource-management scenario game so Money Mastery is the sole learning experience. Replace Money Mastery's current layout with a Duolingo-style level progression path where every 2 questions advance the user by 1 level—forming 5 levels across the 10 challenges. Completed, current, and locked nodes are visually distinct and accessible, and the Dashboard widget reflects the user's level and `"X/10"` progress.

## Constraints

- The 10 Money Mastery challenges are grouped into 5 levels of 2 questions each: Level 1 (Q1–Q2), Level 2 (Q3–Q4), Level 3 (Q5–Q6), Level 4 (Q7–Q8), and Level 5 (Q9–Q10).
- The backend (`api/challenges.py`, `api/routes/challenges.py`) remains the sole authority for correct answers, sequential order enforcement, the two-attempt reveal rule, and immutability of finished challenges; the browser never decides whether a level or question is unlocked on its own.
- Existing `challenge_progress` rows in Postgres work without migration loss—a user who has finished 4/10 challenges automatically lands at Level 3, Q5.
- All Financial Quest resource-management scenario code, UI, translations, and local browser scenario-progress keys are deleted cleanly rather than commented out.
- Node states (completed, current/active, locked) are never communicated by color alone (use icons, labels, and ARIA states) and meet WCAG AA contrast in Light and Dark modes on both desktop and mobile viewports.
- Async saves in `useChallengeProgress` ignore stale results that resolve after a sign-out, workspace change, or reload.
- Full English and Spanish UI text for all level labels, milestone markers, and statuses.
- Every unit test, old and new, runs in under a second on this computer, because CI runs on a much slower machine.
- No new dependencies unless the plan makes the case for one.

## Decisions

- **Level progression and unlocking:** A user unlocks Question $N+1$ as soon as Question $N$ is finished (whether answered correctly or revealed after two wrong attempts). Completing both questions in a level marks that level's milestone as complete and unlocks the next level.
- **Path layout:** The progression displays as a winding or stepped vertical path of interactive nodes grouped into the 5 levels, reflowing cleanly on mobile widths with full keyboard navigation between nodes.
- **Dashboard widget:** The Dashboard's Money Mastery widget updates to show the user's current level alongside the `"X/10"` count and links directly to the Money Mastery path.
- **Crisis-to-Success bar:** The bar is removed everywhere, including its labels and translations. The Money Mastery page shows the level path; the Dashboard widget shows the current level, `"X/10"` and the button.
- **Name:** The navigation tab, page heading and the Dashboard tips card's link read "Money Mastery". The Financial Quest name is retired from the UI.
- **Sample data readiness:** `npm run seed -- --email <email>` continues to seed sample Money Mastery progress (`is_sample = true`) so the path displays completed, active, and locked levels from the first visit; `npm run empty` continues to clear only sample rows.

## Not in this change

- Adding more than 10 Money Mastery challenges.
- Leaderboards, XP, streaks, hearts/lives, or sharing progress between people.
- Changing the backend's answer-checking, row-locking, or two-attempt reveal rules.

## Success criteria

1. `npm run check` passes.
2. The old Financial Quest resource-management scenario is completely removed from the UI, local storage, translations, and codebase.
3. Money Mastery renders a 5-level Duolingo-style path (2 questions per level) with clear completed, active, and locked states in Light and Dark modes on desktop and mobile.
4. Attempting to open or submit a locked question or level is prevented in both the UI and the API.
5. Existing `challenge_progress` records map accurately to the corresponding level and active question, and the Dashboard widget reflects the current level and `"X/10"` score.
6. Automated accessibility checks and English/Spanish translation parity pass.
