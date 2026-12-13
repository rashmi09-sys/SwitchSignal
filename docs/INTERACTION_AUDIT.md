# Interaction audit (13 Dec 2026)

A script opened 12 routes of the production build at 1440 px, reloaded the page before each control, clicked every visible button, link, tab, option, checkbox and disclosure (up to 70 per page), and compared the page text, URL, downloads and open/selected state before and after.

- Controls clicked: **385**
- Outcomes: navigated 149, UI changed 148, download 5, external link 57, disabled 4, no visible change 22
- Click failures: **0**. Browser console errors: **0**. Every enabled control shows a pointer cursor.
- Each "no visible change" was checked by hand. Every one selects what is already selected (the current page, the default tab, the selected company, the default question, the current sort). None is a dead control.
- The 4 disabled controls are intentional: live actions need live mode, an Olostep key and a spending confirmation.

| Route | Controls | No visible change |
|---|---|---|
| / | 17 | 1 |
| /prospects | 36 | 7 |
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

Already-selected controls:

- /: SwitchSignal home
- /prospects: SwitchSignal home
- /prospects: Prospects
- /prospects: Review Rezora ↗
- /prospects: Table
- /prospects: Sections
- /prospects: Rezora IO rezora.io Verified 49
- /prospects: Areas
- /prospects/rezora.io: Overview
- /switchboard: Rezora IO: Ready
- /switchboard: Test answers
- /switchboard: Service areas
- /discover: Signals · 161
- /discover: Examined signals 24
- /discover: All 24
- /proof-lab: Proof lab
- /proof-lab: Service areas
- /outreach?prospect=rezora.io: R Rezora IO 4 drafts
- /outreach?prospect=rezora.io: Cold email
- /preview/<token>: Areas
- /preview/<token>: cURL
- /activity: Olostep requests
