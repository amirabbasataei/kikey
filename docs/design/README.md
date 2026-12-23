# Design direction

**Status: approved by the owner on 23 December 2026.** Built in [packages/ui](../../packages/ui/src).

[directions.html](directions.html) shows the approved screens with sample data. It is one file with everything embedded, so it also works offline. When this page and a screen disagree, ask the owner. [PLAN.md](../../PLAN.md) sections 5.9 and 5.10 hold the rules, and this page holds the details.

## Where it comes from

- [2.png](2.png) is the base: dark blue, one large ring for today, a sheet with the day's events, and one large button.
- [3.png](3.png) gave the weekly bars.
- Three earlier directions (Ruler, Tile and Sun) with a horizontal "day line" were rejected.

## The two signature elements

**Ring.** The worked part of the required time. It starts at the top, runs clockwise and stops at a full circle. On a day off without required time it is full as soon as there is work.

| Use              | Size, stroke | Tone                                                                 |
| ---------------- | ------------ | -------------------------------------------------------------------- |
| Own day          | 202, 14      | Amber                                                                |
| Person in a list | 32, 4        | Gray when on time, orange when late, a pink empty circle when absent |

**Weekly bars.** One bar per working day, with Saturday on the right. Bars start at zero, and today is amber. A dashed line marks the required time. When the rule differs per weekday, each day has its own line. Tapping a bar shows that day.

The required time always comes from the employee's work rule. The 8:30 in the sample is the pilot's rule.

## Colors

The values are in [tokens.css](../../packages/ui/src/tokens.css), and a test checks their contrast. Use the names, never raw colors.

| Token                          | Meaning                                           |
| ------------------------------ | ------------------------------------------------- |
| `bg`, `sheet`, `track`, `line` | Page, raised area, quiet fill, borders            |
| `ink`, `soft`                  | Text and secondary text                           |
| `brand`, `on-brand`            | The main button, one per screen                   |
| `accent`                       | Own time, selected tab, text actions              |
| `present`                      | Only "present"                                    |
| `late`                         | Lateness. An orange that is clearly not the amber |
| `absent`                       | Absence, disputes and form errors                 |
| `bar`, `bar-selected`, `goal`  | Weekly bars                                       |

Color marks exceptions. People who are on time look neutral. Text always says the same as the color.

**Light work area.** On a desktop, "کارکرد ماه" and "فیش‌های حقوقی" have a light work area for everyone who opens them, the CEO included. Set `data-theme="light"` on the work area only. The side menu stays dark. On a phone, everything is dark.

**Print** is black on white.

## Type and numbers

- Vazirmatn, served from our own domain, under the SIL Open Font License.
- Persian digits everywhere. A length of time is `۴:۱۲`, a time of day is `۰۸:۲۷`.
- Fixed-width digits in tables, lists and running clocks. Natural width in the large time inside the ring and in sentences.

## Layout

| App            | Phone                                                             | Desktop                                                |
| -------------- | ----------------------------------------------------------------- | ------------------------------------------------------ |
| Employee app   | Ring, sheet, main button at the bottom, three tabs                | None                                                   |
| Management app | Tabs امروز، درخواست‌ها، کارکنان، بیشتر. Details in a bottom sheet | Side menu. Details in a side panel, list stays visible |
| Kiosk          | None                                                              | Tablet. QR code always on a plain white plate          |

The bottom sheet closes with its handle, Escape, a tap outside, the back gesture and a swipe down. `Dialog` has the first three. The back gesture and the swipe come with the first real sheet, in Phase 3.

The two apps have different icons, because some people install both: an amber ring on dark blue for the employee app, and a dark list on amber for the management app.

## Behavior the owner approved

- **Net values.** "کسری" and "اضافه‌کار" show what is left after they offset each other. A note above the table says so, and the side panel has the full amounts.
- **CEO's requests.** By default, requests from managers and requests that have waited more than one working day. "همه" shows the rest.
- **Offline.** Approving and rejecting are off, and the screen says why.
- **Undo.** Approve with one tap, then "برگرداندن" for six seconds. Reject asks for a short reason.
- **Not yet arrived** is not absent until the start window ends.
- **People who do not punch** appear under "بدون ثبت", never as absent.
- **Personal section.** "بیشتر", and the side menu on a desktop, give managers and the CEO their own leave and payslips. Its screens are designed in Phases 9 and 12.

## Components

`Button`, `Input`, `ListRow`, `Table`, `Dialog`, `ToastProvider` with `useToast`, `EmptyState`, `Ring` and `WeekBars`. Add a component when a screen needs it, not earlier.
