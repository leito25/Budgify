# Intent: Finance Minigame

## Problem

The finance minigame currently lacks user engagement because it has no progression system or clear incentives. With only a few isolated questions and no rewards, there is little to motivate personal and small-business users to participate or return.

## Proposed outcome

Extend the existing Financial Quest tab into the dedicated financial literacy experience, paired with a score widget and a call-to-action (CTA) on the home page that directs users to complete the challenges. No new navigation tab is added.

- **Challenge Structure:** Start with 10 interactive challenges based on `moneymastery/money_mastery_credit_loans_quest.md`. Challenges should start easy and progressively increase in difficulty.
- **Progression Bar:** Include a visual progression bar moving from **"Crisis"** to **"Success"**. The bar fills incrementally with each correctly answered challenge.
- **Forgiving Feedback Loop:** Do not penalize users for wrong answers. If a user makes 2 incorrect attempts on a question, reveal the correct answer along with a brief explanation so they can learn and move forward.

## Constraints

- Each user in Personal mode and each individual member in Small Business mode has their own independent minigame progression and score data stored in the database.
- Use vivid colors aligned with the brand guidelines in `docs/Brand.md`.
- Both the backend API and the frontend page validate every submitted answer and progression update.
- Every unit test (existing and new) runs in under a second locally, because CI runs on a much slower machine.
- No new dependencies unless the implementation plan makes a clear case for one.

## Decisions

- **Existing users:** Users in existing databases start at 0 completed challenges ("Crisis") with no pre-filled progress.
- **Seed and empty:** `npm run seed` may populate sample minigame progress for demo accounts. `npm run empty` (and the steps in `docs/STATUS.md` for clearing sample data in Supabase) clears sample minigame progress along with other sample records.

- **Personal-mode storage:** Minigame progress is stored on the server, per signed-in user, in Personal mode as well as Small Business. This is an exception to the spec, where other Personal data and the existing Financial Quest progress stay in the browser. `docs/spec.md` must be updated to say so.
- **Relationship to Financial Quest:** The 10 challenges extend the existing Financial Quest tab rather than adding a new tab or replacing it. The existing scenarios and net-worth score stay. The plan decides the layout within the tab.
- **Score:** The score is the number of challenges completed out of 10, shown as "X/10". It is the same value that drives the "Crisis" to "Success" bar. Wrong answers never change it.

## Not in this change

- Additional quests beyond the initial 10 challenges from `money_mastery_credit_loans_quest.md`.
- Leaderboards or social sharing between team members.
- Personal preferences (theme settings stay where they are).

## Success criteria

1. `npm run check` passes.
2. The home page displays a score widget ("X/10") and CTA that navigates to the Financial Quest tab, where the challenges are played.
3. Users can play through all 10 challenges in order of increasing difficulty, and the "Crisis" to "Success" progression bar updates with each completed challenge.
4. Wrong answers do not deduct points; after 2 incorrect attempts on a question, the correct answer and a brief explanation are revealed so the user can proceed.
5. Progress is persisted per user in the database—both in Personal mode and for individual users within a Small Business team.
6. The UI uses vivid styling consistent with `docs/Brand.md`.
