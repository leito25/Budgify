# Plan: Dark-mode input borders

## Files that change

| File                                                                       | Change                                                                                                                                                                                     |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shared/styles/tokens.css`                                                 | Light: `--field-border: transparent`. Dark: `--field-border: #252f31` and `--field-background: #5b756b`.                                                                                   |
| `shared/styles/global.css`                                                 | The `.field`, `.search-field`, `.signin-card` and `.toolbar-controls` field rules use the tokens. One state rule for hover, focus and invalid fields. Dark placeholder color `var(--ink)`. |
| `shared/styles/search.css`                                                 | The search box uses the tokens.                                                                                                                                                            |
| `src/settings/settings.css`, `src/business-settings/business-settings.css` | Text areas use the tokens.                                                                                                                                                                 |
| `shared/styles/print.css`                                                  | Reset the field tokens so dark fields do not print moss.                                                                                                                                   |
| `tests/e2e/app.spec.ts`                                                    | Two existing assertions measure the field fill, not its border, against the panel.                                                                                                         |
| `docs/spec.md`                                                             | The dark border shows when a field is not hovered, focused or invalid.                                                                                                                     |
| `.github/skills/brand/SKILL.md`                                            | Add the dark field exception to the `#5E8A77` border rule.                                                                                                                                 |
| `docs/Status.md`                                                           | Record the change and what was not run.                                                                                                                                                    |

No `.tsx` files change. The existing classes cover every field.

## Order of work

1. Add the tokens to `tokens.css`.
2. Point the field rules at them:
   - Fill: `var(--field-background, <today's fill>)`. Today's fill is `var(--panel)` for the search box and top-bar selects, and `var(--control-background)` elsewhere. Light mode has no `--field-background`, so each field keeps its fill.
   - Border: `box-shadow: inset 0 0 0 1px var(--field-border)`.
3. In `global.css`, restore today's border color for states other than rest:

   ```css
   :where(input, select, textarea):is(:hover, :focus, [aria-invalid="true"]) {
     --field-border: var(--control-border);
   }
   ```

   This changes only the token, so the focus outline and the Settings error border still apply.

4. Add the dark `input::placeholder` color.
5. In the dark-capable `:root` block of `print.css`, set `--field-border: transparent` and `--field-background: initial`. `initial` brings back each field's own fill.
6. In `app.spec.ts`, replace the two `getControlBoundaryContrast` calls for `.search-field input` and `.field input` with the contrast of the field's background against `.table-section` and `.dialog`. Keep the helper, which `challenges.spec.ts` uses.
7. Update the spec, brand skill and Status.
8. Run `npm run check:quick` and fix failures until it passes.

## Risks

- **Faint state borders:** `#5E8A77` on the new fill is hard to see. Focus still has the Cerulean outline, and errors have text. The intent keeps these colors.
- **Settings error border:** the 2px danger border is about 2.2:1 against the moss fill, though it stands out from the panel.
- **Settings address text area:** its own rule already overrides the danger border. It keeps showing `#5E8A77` when invalid; fixing that is outside this change.
- **Browser autofill:** sign-in fields filled by the browser may show the browser's fill instead of the token.
- **Native controls:** select lists and date pickers vary by browser and system.
- **Disabled fields:** they stay faded and can fall below 3:1, which the accessibility rule allows.
- **New fields:** a field styled outside these rules would miss the tokens.

## Proof

No tests are added. The two assertions in step 6 are updated because they require a 3:1 border, which `#252f31` cannot give.

**Unit (`npm run test:unit`, also in `check:quick`):** the existing Vitest and pytest suites pass unchanged, including the layout, theme, search box and settings page tests. They do not check the new colors.

**End-to-end (`npm run test:e2e`, run by the lead on their own computer):** the whole suite passes. The most relevant tests are:

- `app.spec.ts`: dark-mode accessibility scans, field fill and text contrast, keyboard focus outline and print colors.
- `settings.spec.ts` and `business-settings.spec.ts`: accessibility and errors in Light and Dark.
- `menu.spec.ts`, `search.spec.ts`, `sign-in.spec.ts`, `preferences.spec.ts` and `reports.spec.ts`: theme choice and the pages with fields.

No existing test checks the `#252f31` border or compares light-mode appearance.
