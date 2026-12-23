# Intent: Deep Forest dark mode

## Problem

Dark mode is a cold blue-green with black panels. The owner wants it to feel closer to nature.

## Proposed outcome

Dark mode uses the Deep Forest palette: pine-tinted surfaces, mint text and an emerald accent, on every page and in both workspaces.

## Constraints

- Night Canopy `#0A1210` page, Pine Shadow `#14221E` cards, tables, dialogs and sheets, Dark Moss `#243832` grid lines and dividers, Mint Frost `#F0FDF4` text, Sage Gray `#8CA39B` supporting text and icons, Vibrant Emerald `#10B981` interactive elements and progress.
- Text meets 4.5:1; large text and controls meet 3:1.
- Panels stay rounded with no outline.
- Marigold, Coral, Cerulean and Raspberry keep their meaning and dark-mode shades.
- Light mode, printing and the report sheet look as before.
- No new dependency.

## Not in this change

- Fonts, layout, a new theme option, the browser `theme-color` tag.

## Success criteria

1. `npm run check` passes.
2. In Dark, the page, panels and text use the palette values.
3. Automated accessibility scans pass in Dark, and input borders reach 3:1.
4. Light mode and print colors are unchanged.
5. The brand skill and spec describe the new dark mode.

## Decisions

- Your palette replaces the neutrals and accent; status colors stay (owner's choice).
- Input and control borders use a lighter moss, `#5E8A77`, because Dark Moss reaches only 1.3:1 (owner's choice).
- Text on emerald buttons is Night Canopy, because white reaches only 2.5:1.
- Inner blocks, lanes and tinted status surfaces use pine-tinted shades derived from the palette.
