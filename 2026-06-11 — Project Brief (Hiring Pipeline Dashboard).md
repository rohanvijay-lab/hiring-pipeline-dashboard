# Hiring Pipeline Dashboard — Project Brief

**Built:** 11 June 2026 · **Owner:** Pranav (data + daily use) · **Maintainer:** Rohan
**Source spec:** Pranav's handoff document + `Hiring_Pipeline_Dashboard.xlsx` (prototype, kept in this folder as the reference implementation)

The system makes hiring proactive: for every upcoming exit it computes when the replacement search must begin (last working day − 42 days: one month of HR lead time + two weeks of knowledge-transfer overlap) and surfaces it before it becomes urgent.

---

## The system through CODE

| Stage | Component | What it does |
|---|---|---|
| **Capture** | Google Form — *New joiner — Programming Team* | One entry per new person at onboarding. Created programmatically by `Setup.gs`; raw responses are preserved untouched on the linked Form Responses tab. Resignations, extensions and status changes are edited directly in the Roster sheet — they are state changes, not new captures. |
| **Organise** | Google Sheet — Roster / Requirements / Settings tabs | Single source of truth. Roster: columns A–J are input, K–O compute live (status, probation, last working day, search-start, alert). Requirements: agreed additional hires per centre × type. Settings: every business rule as an editable value — no formula edits ever needed. |
| **Distil** | `Logic.gs` (mirrored by sheet formulas) | The business rules: LWD per employment type, probation flagging, search-start dates, alert states, gap math, watchlists. One authoritative implementation feeds the dashboard, the emails, and (via formulas Setup writes) the sheet itself. |
| **Express** | Apps Script web app (`Index/Styles/Script.html`) + daily reminder emails (`Reminders.gs`) | The dashboard in the .scp design system, always current on open. Emails fire only on state changes (green→amber→red) plus a Monday digest — signal, not noise. |

The O and D layers can be re-ruled entirely from the Settings sheet without touching C or E — the modularity the framework promises.

## Decisions made (and why)

1. **"Required" = additional hires beyond current staff** (confirmed with Rohan, 11 Jun). The prototype's formula actually computed the *other* interpretation — see the Cross-check doc. Implemented as: each Requirements row has a **Set On** date; the gap counts down as new joiners with a start date on/after Set On land. Zero extra data entry — the form feeds it.
2. **Reminders in v1** (confirmed). Daily trigger; emails only on alert escalations, new intern-review nudges, and a Monday summary. State is remembered between runs so nothing repeats.
3. **Restricted access** (confirmed). Apps Script has no "specific people" web-app tier, so access is enforced in code: `doGet` checks the viewer against `DASHBOARD_VIEWERS` on Settings. Deploy as *Execute as me* + *paraminnovation.org only*; the allowlist does the real gating.
4. **Exited people stay in the roster.** Their Status flips to "Exited", they leave headcount automatically, and they show under "Recent exits" for 60 days so a missed backfill is never silent. (The prototype counted leavers in headcount forever.)
5. **No emoji anywhere** — per the brand kit. Alerts are text labels with conditional-format colours in the sheet and status pills in the dashboard.
6. **`schedule_note` folded into Notes** — one less column for Pranav to maintain; the prototype already did this informally.
7. **Notice-period defaults live in Settings**, applied automatically when the cell is blank (2 months FT, 1 month PT, 0 interns) — both in the sheet formula and in the form handler.

## What Pranav does day-to-day

- **New joiner:** fill the form. Done.
- **Resignation:** enter Notice Served Date in the Roster row. Everything else computes.
- **Intern extension / conversion:** set Intern Status; the alarm suppresses, and the system nudges 21 days before the term lapses so the record never goes stale.
- **Check the pipeline:** open the web app. The red/amber items at the top are the to-do list.

## Known gaps / future work (unchanged from handoff)

- Roster population — blocked on Pranav's real data; six SAMPLE rows demonstrate every scenario, delete them once real rows are in.
- WhatsApp-style reminders — email only for now (stack-native); revisit if email gets ignored.
- HR system integration (long-term, needs Yashwanth/HR conversation).
