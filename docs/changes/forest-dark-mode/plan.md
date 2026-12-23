# Plan: Deep Forest dark mode

## Files, in order

1. `shared/styles/tokens.css`: dark-mode tokens only.
2. `tests/e2e/app.spec.ts`: assert the palette in the existing dark-mode test. `tests/e2e/settings.spec.ts`: update the expected dark button colors.
3. `.github/skills/brand/SKILL.md`, `docs/spec.md`, `docs/specs/financial-quest.md`, `docs/specs/workspace-preferences.md`, `docs/specs/workspace-lock.md`: describe the new colors.
4. `docs/Status.md`.

## Found while testing

- Sage Gray on the amber warning surface was 4.15:1, so the dark warning and marigold surfaces were darkened to `#3d300b`.

## Risks

- Lower contrast on tinted surfaces: covered by the existing accessibility scans.
- Print inherits some dark tokens: the existing print assertion covers ink and background.

## Proof

- Dark-mode e2e: page, dialog and text colors match the palette; existing contrast and axe checks pass.
- `ui-check` of the main pages in Dark.
