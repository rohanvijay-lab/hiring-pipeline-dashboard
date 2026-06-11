# Hiring Pipeline — Cross-check: handoff vs prototype vs build

Per Rohan's instruction (11 Jun 2026) the handoff document and the prototype xlsx were cross-checked line by line before the rebuild. Findings, and what the build does about each:

## Genuine inconsistencies found

### 1. The "required" gap math contradicted itself — **fixed**
The handoff and the Requirements-tab note both say *"required" means ADDITIONAL hires beyond current staff*. But the prototype's formula (`Gap = C2 − D2`, i.e. required − current headcount) and its own Read Me (*"Gap = required minus current headcount"*) implement the **total-target** interpretation. With Whitefield needing "5 more full-timers" while already having 5, the prototype would have reported a gap of **0** — silently cancelling the entire agreed hiring plan.

**Build:** each Requirements row gets a **Set On** date. Gap = additional needed − new joiners (matching centre+type) whose start date ≥ Set On. The number counts down as hires land, which is what "additional" actually means. Current headcount is still shown alongside, but it no longer cancels the requirement.

### 2. Exited staff inflated headcount forever — **fixed**
The prototype's `COUNTIFS` counted every roster row with no notion of someone having left. Six months in, headcount would be fiction unless Pranav manually deleted rows — and deleting rows destroys history.

**Build:** a computed **Status** column (Active/Exited, from last working day vs today). Headcount counts Active only; exits stay as rows, appear under "Recent exits" for 60 days (so a missed backfill is visible), then quietly age out of view.

### 3. A past-due exit alarmed forever, then lied — **fixed**
In the prototype, a person whose LWD passed stayed "🔴 START SEARCH NOW" permanently. The build moves them to Exited/Recent exits instead, keeping the red list meaning exactly one thing: *searches that must start now for people still here*.

### 4. Blank notice period broke the LWD formula — **fixed**
Prototype: if column I was blank, `EDATE(H2, I2)` treated it as 0 → LWD = notice date, silently wrong for a confirmed full-timer. Build: blank notice period falls back to the Settings default for that employment type (2 FT / 1 PT / 0 intern), in both the sheet formula and the script.

### 5. Constants were hardcoded into formulas — **fixed**
The handoff explicitly asks for *"configurable constants, not hardcoded"*; the prototype embeds 42, 30, 3 and the notice defaults inside each formula. Build: a **Settings** tab; formulas read it via VLOOKUP, and `Logic.gs` reads the same values. One edit changes the whole system.

## Smaller deltas from the handoff (deliberate)

- **Emoji alerts → text + colour.** The brand kit forbids emoji outright. Sheet: text labels with conditional formatting. Dashboard: status pills.
- **`schedule_note` field dropped** — folded into Notes (the prototype had already done this informally with Ravi). One less column to maintain.
- **Intern-status applies to part-time too** (the handoff implies it; the prototype's formula already treated all non-full-time the same). "Converting"/"Extension likely" suppress part-time exits identically.
- **Intern extension nudge built, not deferred.** The handoff listed the "Extension likely lapsed with no nudge" gap as future work; it was cheap to include — suppressed records surface on the dashboard watchlist and in email 21 days (configurable) before the term lapses, flagged "lapsed" after.
- **Hire-next list is unlimited** — the prototype's SMALL/INDEX/MATCH showed only the top 5 (and broke on tied search-start dates, since MATCH always returns the first duplicate). Server-side sorting has neither limit.

## Verification record

- All six prototype sample scenarios reproduce exactly (probation flag, LWD, alert) — tested in JavaScriptCore against `Logic.gs` with today = 11 Jun 2026: Asha confirmed/no exit, Vikram probation, Meera red, Karthik suppressed, Divya amber, Ravi green.
- Extra edge cases tested: resignation during probation on the same day (red, LWD = today), resignation during probation yesterday (Exited), EDATE month-end clamping (31 Dec + 2 months → 28 Feb).
- Dashboard render verified headlessly (18/18 structural checks, no emoji, no leaked `undefined`); open `dashboard-preview.html` in a browser for the visual.

## Open question intentionally left open

The handoff says the "additional hires" interpretation is *confirmed but worth re-verifying with Pranav*. The build follows it (per Rohan, 11 Jun). If Pranav actually meant total targets, the change is one edit: replace the Requirements numbers with targets and read the gap as `target − active headcount` — the Active Headcount column is already on the tab.
