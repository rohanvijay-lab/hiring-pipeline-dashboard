# Hiring Pipeline — Deployment SOP

Everything deploys from this folder. Total time: ~15 minutes. No code edits needed.

## 1. Create the spreadsheet

1. In Drive, create a new **Google Sheet** named `Hiring Pipeline — Programming Team`.
   (Do **not** upload the prototype xlsx — Setup builds everything fresh, including the six sample rows.)
2. **Extensions → Apps Script.** Name the project `Hiring Pipeline`.

## 2. Paste the code

Create these files in the Apps Script editor (File → New) and paste the matching file from this folder:

| Editor file | Source in this folder |
|---|---|
| `Code.gs` (rename the default) | `Code.gs` |
| `Logic.gs` | `Logic.gs` |
| `Setup.gs` | `Setup.gs` |
| `Reminders.gs` | `Reminders.gs` |
| `Index.html` (File → New → HTML) | `Index.html` |
| `Styles.html` | `Styles.html` |
| `Script.html` | `Script.html` |

Then: **Project Settings (gear) → check "Show appsscript.json"** and confirm the timezone is `Asia/Kolkata`; if not, edit the manifest's `"timeZone"` value.

## 3. Run setup

1. In the editor, select **`setupHiringSystem`** and Run. Authorize when prompted (it needs Sheets, Forms, Mail and Triggers).
2. It builds: Roster (with validations, live formulas, conditional formatting, sample rows), Requirements (agreed June 2026 numbers), Settings, Read Me — plus the **New joiner form** (linked to this sheet) and both triggers (form-submit → roster row; daily reminder check).
3. Re-running it later is safe — it never deletes data, and it's the way to refresh formulas after a logic change.
4. Run **`getFormUrl`** and check the log (View → Logs) for the form link. Bookmark it for Pranav.

## 4. Configure Settings

On the **Settings** tab:

- `DASHBOARD_VIEWERS` → `pranav's-email@paraminnovation.org` (comma-separate to add more; Rohan's account owns the script so it always has access).
- `REMINDER_EMAILS` → Pranav's email (blank means the script owner gets them).
- Every business rule (lead time 42, amber window 30, probation 3, notice defaults 2/1) lives here too — change the value, and the dashboard, emails **and sheet formulas** follow (formulas read Settings via VLOOKUP).

## 5. Deploy the web app

1. **Deploy → New deployment → Web app.**
2. *Execute as:* **Me** · *Who has access:* **Anyone within paraminnovation.org**.
   (The real restriction is the `DASHBOARD_VIEWERS` allowlist — anyone not on it sees a polite refusal, even with the link.)
3. Copy the web app URL — that is the dashboard. Share it with Pranav.

## 6. Verify (5 minutes)

- Open the web app: the six SAMPLE rows should show **Meera red, Divya amber, Ravi green**, Vikram under probation, Karthik suppressed.
- Submit a test form entry; confirm it lands in Roster with the right notice-period default; delete the row after.
- Run **`testReminderEmail`** in the editor — you should receive the alert email within a minute.
- Open the web app in an incognito window with a non-allowlisted account — it should refuse.

## 7. Hand to Pranav

- Delete the SAMPLE rows once real roster data is in (Pranav can paste rows directly into A–J, or backfill via the form).
- On the Requirements tab, confirm the **Set On** dates equal the day each "additional hires" number was agreed.
- The **Read Me** tab in the sheet is Pranav's user manual.

## Troubleshooting

- **Dashboard says "could not load"** → Apps Script editor → Executions: the failing run shows the error. Most likely a renamed tab — tab names must stay `Roster` / `Requirements` / `Settings`.
- **Form submissions not appearing in Roster** → check the form-submit trigger exists (Triggers page); re-run `setupHiringSystem` to reinstall.
- **No reminder emails** → triggers run in the owner's account; check Executions for `sendDailyReminders`, and that `REMINDER_EMAILS`/spam folder are right.
- **Changed a rule in Logic.gs** → re-run `setupHiringSystem` so sheet formulas match, then create a **new deployment version** (Deploy → Manage deployments → edit → version: New).
