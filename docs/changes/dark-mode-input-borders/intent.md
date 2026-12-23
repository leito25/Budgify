# Intent: Dark-mode input borders

## Problem

In dark mode, the borders of select menus and text boxes use the current theme border color. The owner wants these fields to use a specific, subtler border color, `#252f31`. On the black dark-mode fields, that border is too faint to meet the contrast rule in the spec.

## Proposed outcome

In dark mode, every select menu, text input, search box and text area in the app has a `#252f31` border when at rest. To keep the fields recognizable with such a faint border, their fill is made lighter than today. This applies in both Personal and Small Business, on every page with these fields: sign-in, the loan and income editors, Settings, Business settings, the top-bar search and the language and filter selects. Light mode looks the same as it does today.

## Constraints

- The resting border color is exactly `#252f31` in dark mode, for `select` elements, text-entry inputs (text, email, password, number, date, search) and text areas.
- Hover, focus and error borders keep their current colors. Errors are still not shown by color alone.
- The field fill in dark mode is lighter than the current one, so that the field meets the spec's 3:1 contrast for UI components against the panel behind it. Text typed in the field still meets 4.5:1 against the new fill.
- Both colors (the border and the fill) are defined once as theme tokens in `shared/` and used by every field. No page or component hard-codes them.
- Light mode is unchanged.
- Buttons, panels, tables, checkboxes, radio buttons and charts keep their current borders and fills.
- Dark mode applies when the user chooses Dark, or chooses System and the device is in dark mode.
- No new tests are added. The existing suites must still pass.
- No new dependencies.

## Not in this change

- Any other dark-mode color: page background, panels, text, accents.
- Any change to light mode.
- Changing hover, focus or error styling.
- Changing the size, spacing or shape of the fields.
- Adding an end-to-end test for the border color.

## Success criteria

1. `npm run check` passes.
2. In dark mode, the resting border color of every select menu, text input, search box and text area on every page is `rgb(37, 47, 49)`.
3. In dark mode, each of those fields meets 3:1 contrast against the panel behind it, and its typed text meets 4.5:1 against the field fill.
4. The border and fill each come from one shared token, and `#252f31` appears in no other file.
5. In light mode, the fields look the same as before.
6. In dark mode, a focused field and a field with an error are still visibly different from a resting one.
7. Buttons, panels and tables look the same as before in both modes.

## Assumptions and unresolved conflicts

- **The lighter fill has no exact color yet.** You chose a lighter fill but gave no value, so I left it open. The plan has to choose one. Against black panels, meeting 3:1 needs a fairly light gray fill, and Sea Mist text (`#CDD8DB`) may then fall short of 4.5:1. If no fill satisfies both, either the text color in fields changes too, or you accept the exception or pick a lighter border. Decide this before the plan is written.
- **"Text box" includes the search box and text areas,** as you selected.
- **"Rest" means no hover and no focus.** The spec's Design section probably needs no edit under the lighter-fill option, but check it once the fill is chosen.

## Decisions

- Dark field fill is `#5B756B`: 3.29:1 on panels (`#14221E`, not black), 3.80:1 on the page, and 4.77:1 with the existing Mint Frost field text (not Sea Mist).
- Placeholder text in dark fields uses Mint Frost too, because Sage Gray reaches only about 1.5:1 on the new fill.
- New field-only border and fill tokens leave `--control-border` and `--control-background` to their other users; light mode keeps each field's current fill and transparent border.
- "`#252f31` appears in no other file" means no other code or style file; this change's documents may name it.
- The field style is described in the spec's Design section with no new area file; the brand skill's `#5E8A77` input border now conflicts for fields, so the build should add this field exception to the skill.
