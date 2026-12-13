# Interaction audit (13 Dec 2026)

A script opened 12 routes of the production build at 1440 px, reloaded the page before each control, clicked every visible button, link, tab, option, checkbox and disclosure (up to 70 per page), and recorded what happened.

- Controls clicked: **385**
- Outcomes: NO 24, navigated 149, UI 146, download 5, disabled 4, external 57
- Click failures: **0**. Browser console errors: **0**. Every enabled control has a pointer cursor.
- 24 clicks showed no change. Each was checked by hand: they select something that is already selected (default tab, current page, selected company, default question) or reorder a table without changing its text (sort headers, verified to reorder). None is a dead control.
- Disabled controls are intentional: live research and "Run with Olostep" need live mode and a spending confirmation.

| Route | Controls | No visible change (explained above) |
|---|---|---|
| / | 17 | 1 |
| /prospects | 36 | 9 |
| /prospects/rezora.io | 20 | 1 |
| /switchboard | 39 | 3 |
| /discover | 68 | 3 |
| /proof-lab | 64 | 2 |
| /outreach?prospect=rezora.io | 32 | 2 |
| /preview/<token> | 43 | 2 |
| /activity | 12 | 1 |
| /credits | 9 | 0 |
| /settings | 10 | 0 |
| /overview | 35 | 0 |
