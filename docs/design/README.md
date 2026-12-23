# Design direction

**Status: waiting for the owner's choice.**

Open [directions.html](directions.html) in a browser. It is one file with everything embedded, so it also works offline. It shows three directions, each with the same employee home, manager dashboard and door tablet.

|          | 1. Ruler                    | 2. Tile                | 3. Sun                                           |
| -------- | --------------------------- | ---------------------- | ------------------------------------------------ |
| Typeface | Vazirmatn                   | Noto Kufi Arabic       | Markazi Text                                     |
| Color    | White, black-green, green   | Turquoise, lapis       | White, ink, saffron                              |
| Density  | High, table first           | Medium, wall of people | Low, exceptions only                             |
| Day line | Bar on a quarter-hour ruler | 24 half-hour tiles     | Thin line that thickens with presence, sun = now |

All three typefaces use the SIL Open Font License, which allows web embedding, and have fixed-width Persian digits.

Parts can be combined, for example "Direction 1, with the kiosk from 3".

## Choice

Not recorded yet. When the owner decides, write here: the chosen direction, any parts taken from the others, the date and the reasons. Then build it in `packages/ui` (Phase 0, item 8) and set `logoSvg` in the brand file.
