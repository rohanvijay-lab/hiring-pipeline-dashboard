/* ============================================================
   Hiring Pipeline — Setup.gs
   One-time (and re-runnable) builder. Run setupHiringSystem()
   from the editor after pasting the code into the container-bound
   Apps Script of the Hiring Pipeline spreadsheet.

   It is idempotent: existing data is never deleted; tabs, headers,
   validations, formulas, conditional formats, the new-joiner Form
   and the triggers are created or refreshed in place.
   ============================================================ */

var ROSTER_HEADERS = [
  'Name', 'Centre', 'Type', 'Role', 'Start Date', 'Term End Date',
  'Intern Status', 'Notice Served Date', 'Notice Period (months)', 'Notes',
  'Status', 'Probation', 'Last Working Day', 'Start Search By', 'Alert'
];
var ROSTER_INPUT_COLS = 10;     // A..J are Pranav's; K..O compute
var ROSTER_ROWS = 400;          // formula depth

var INTERN_STATUSES = ['Confirmed exit', 'Extension likely', 'Converting'];

function setupHiringSystem() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  setupSettingsSheet_(ss);
  setupRosterSheet_(ss);
  setupRequirementsSheet_(ss);
  setupReadMeSheet_(ss);
  setupForm_(ss);
  setupTriggers_(ss);
  SpreadsheetApp.flush();
  Logger.log('Setup complete. Form URL: ' + getFormUrl());
}

function getOrCreateSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

/* ---------- Settings ---------- */
function setupSettingsSheet_(ss) {
  var sheet = getOrCreateSheet_(ss, SHEETS.SETTINGS);
  if (sheet.getLastRow() > 1) return;   // already populated — leave edits alone
  var rows = [
    ['Key', 'Value', 'What it means'],
    ['SEARCH_LEAD_DAYS', 42, 'Days before Last Working Day when the search must begin. HR lead time (1 month) + KT overlap (2 weeks).'],
    ['AMBER_WINDOW_DAYS', 30, 'Search-start dates within this many days show as "Search starts soon".'],
    ['PROBATION_MONTHS', 3, 'Full-time probation length from start date.'],
    ['EXIT_WINDOW_DAYS', 90, 'The dashboard exits window.'],
    ['RECENT_EXIT_WINDOW_DAYS', 60, 'How long a past exit stays visible on the dashboard.'],
    ['INTERN_REVIEW_WINDOW_DAYS', 21, 'Nudge window before a suppressed intern/PT term end lapses.'],
    ['NOTICE_FT_MONTHS', 2, 'Default notice period for confirmed full-time staff. Override per person in Roster column I.'],
    ['NOTICE_PT_MONTHS', 1, 'Default notice period for part-time staff.'],
    ['REMINDER_EMAILS', '', 'Comma-separated reminder recipients. Blank = the script owner.'],
    ['DASHBOARD_VIEWERS', '', 'Comma-separated emails allowed to open the web app. The owner always can. Blank = owner only.'],
    ['REMINDER_HOUR', 8, 'Hour of day (IST) for the daily alert check.']
  ];
  sheet.getRange(1, 1, rows.length, 3).setValues(rows);
  sheet.getRange(1, 1, 1, 3).setFontWeight('bold');
  sheet.setColumnWidth(1, 230).setColumnWidth(2, 110).setColumnWidth(3, 520);
  sheet.getRange(2, 3, rows.length - 1, 1).setWrap(true).setFontColor('#6B6B6B');
}

/* ---------- Roster ---------- */
function setupRosterSheet_(ss) {
  var sheet = getOrCreateSheet_(ss, SHEETS.ROSTER);
  sheet.getRange(1, 1, 1, ROSTER_HEADERS.length).setValues([ROSTER_HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);

  // Input columns in navy, computed columns greyed — same convention as the prototype.
  sheet.getRange(2, 1, ROSTER_ROWS, ROSTER_INPUT_COLS).setFontColor('#1C1B5E');
  sheet.getRange(2, ROSTER_INPUT_COLS + 1, ROSTER_ROWS, ROSTER_HEADERS.length - ROSTER_INPUT_COLS)
       .setFontColor('#6B6B6B');

  // Dropdown validations.
  setValidation_(sheet, 2, 2, ROSTER_ROWS, CENTRES);          // B Centre
  setValidation_(sheet, 2, 3, ROSTER_ROWS, TYPES);            // C Type
  setValidation_(sheet, 2, 7, ROSTER_ROWS, INTERN_STATUSES);  // G Intern Status
  var dateRule = SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build();
  [5, 6, 8].forEach(function(col) {                            // E, F, H dates
    sheet.getRange(2, col, ROSTER_ROWS, 1).setDataValidation(dateRule);
  });

  // Computed formulas K..O — these mirror computePerson() in Logic.gs.
  var f = {
    K: '=IF($A2="","",IF(AND($M2<>"",$M2<TODAY()),"Exited","Active"))',
    L: '=IF($A2="","",IF($C2<>"Full-time","N/A",IF(EDATE($E2,VLOOKUP("PROBATION_MONTHS",Settings!$A:$B,2,FALSE))>TODAY(),"PROBATION (risk)","Confirmed")))',
    M: '=IF($A2="","",IF($H2<>"",IF($L2="PROBATION (risk)",$H2,EDATE($H2,IF($I2="",IF($C2="Full-time",VLOOKUP("NOTICE_FT_MONTHS",Settings!$A:$B,2,FALSE),IF($C2="Part-time",VLOOKUP("NOTICE_PT_MONTHS",Settings!$A:$B,2,FALSE),0)),$I2))),IF(AND($C2<>"Full-time",$F2<>"",$G2<>"Extension likely",$G2<>"Converting"),$F2,"")))',
    N: '=IF(OR($A2="",$M2=""),"",$M2-VLOOKUP("SEARCH_LEAD_DAYS",Settings!$A:$B,2,FALSE))',
    O: '=IF(OR($A2="",$M2=""),"",IF($M2<TODAY(),"Exited",IF($N2<=TODAY(),"START SEARCH NOW",IF($N2<=TODAY()+VLOOKUP("AMBER_WINDOW_DAYS",Settings!$A:$B,2,FALSE),"Search starts soon","On track"))))'
  };
  Object.keys(f).forEach(function(col) {
    var range = sheet.getRange(col + '2:' + col + (ROSTER_ROWS + 1));
    range.setFormula(f[col]);
  });
  sheet.getRange('M2:N' + (ROSTER_ROWS + 1)).setNumberFormat('d mmm yyyy');
  sheet.getRange('E2:F' + (ROSTER_ROWS + 1)).setNumberFormat('d mmm yyyy');
  sheet.getRange('H2:H' + (ROSTER_ROWS + 1)).setNumberFormat('d mmm yyyy');

  // Conditional formatting: alert column + probation flag.
  var rules = [];
  rules.push(cfRule_(sheet, 'O2:O' + (ROSTER_ROWS + 1), 'START SEARCH NOW', '#F4CCCC'));
  rules.push(cfRule_(sheet, 'O2:O' + (ROSTER_ROWS + 1), 'Search starts soon', '#FCE5CD'));
  rules.push(cfRule_(sheet, 'O2:O' + (ROSTER_ROWS + 1), 'On track', '#D9EAD3'));
  rules.push(cfRule_(sheet, 'L2:L' + (ROSTER_ROWS + 1), 'PROBATION (risk)', '#FCE5CD'));
  sheet.setConditionalFormatRules(rules);

  // Seed the six sample fixtures once, on a fresh sheet only.
  if (sheet.getRange('A2').isBlank()) seedSampleRows_(sheet);
}

function setValidation_(sheet, row, col, numRows, values) {
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(values, true).setAllowInvalid(false).build();
  sheet.getRange(row, col, numRows, 1).setDataValidation(rule);
}

function cfRule_(sheet, a1, text, color) {
  return SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(text)
    .setBackground(color)
    .setRanges([sheet.getRange(a1)])
    .build();
}

function seedSampleRows_(sheet) {
  // Same six scenarios as the prototype — delete once real data is in.
  var rows = [
    ['SAMPLE Asha',    'Jayanagar',  'Full-time', 'Facilitator', new Date(2025, 4, 7),  '', '', '', 2, 'Replace with real data'],
    ['SAMPLE Vikram',  'Whitefield', 'Full-time', 'Ops',         new Date(2026, 4, 2),  '', '', '', 2, 'In probation — see flag'],
    ['SAMPLE Meera',   'Whitefield', 'Intern',    '',            new Date(2026, 3, 2),  new Date(2026, 6, 1),  'Confirmed exit',   '', 0, 'Exit upcoming'],
    ['SAMPLE Karthik', 'Jayanagar',  'Intern',    '',            new Date(2026, 4, 12), new Date(2026, 10, 8), 'Extension likely', '', 0, 'No alarm — likely extends'],
    ['SAMPLE Divya',   'Jayanagar',  'Full-time', 'Facilitator', new Date(2024, 6, 11), '', '', new Date(2026, 5, 1), 2, 'Notice served'],
    ['SAMPLE Ravi',    'Whitefield', 'Part-time', 'Weekend',     new Date(2025, 10, 23), new Date(2026, 8, 19), 'Confirmed exit', '', 1, 'Weekends only']
  ];
  sheet.getRange(2, 1, rows.length, ROSTER_INPUT_COLS).setValues(rows);
}

/* ---------- Requirements ---------- */
function setupRequirementsSheet_(ss) {
  var sheet = getOrCreateSheet_(ss, SHEETS.REQUIREMENTS);
  if (sheet.getLastRow() > 1) return;   // keep Pranav's edits
  var today = new Date();
  var header = ['Centre', 'Type', 'Additional Hires Needed', 'Set On',
                'Hired Since (auto)', 'Still To Hire (auto)', 'Active Headcount (auto)'];
  // Agreed June 2026 values — "Additional Hires Needed" means hires on top of
  // current staff, NOT a total headcount target. Edit column C anytime; when you
  // set a new number, also update Set On so "hired since" counts from that day.
  var rows = [
    ['Jayanagar',  'Full-time', 3, today],
    ['Jayanagar',  'Intern',    3, today],
    ['Jayanagar',  'Part-time', 2, today],
    ['Whitefield', 'Full-time', 5, today],
    ['Whitefield', 'Intern',    8, today],
    ['Whitefield', 'Part-time', 4, today]
  ];
  sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  sheet.getRange(2, 1, rows.length, 4).setValues(rows);
  for (var i = 0; i < rows.length; i++) {
    var r = i + 2;
    sheet.getRange(r, 5).setFormula(
      '=IF($A' + r + '="","",COUNTIFS(Roster!$B$2:$B$' + (ROSTER_ROWS + 1) + ',$A' + r +
      ',Roster!$C$2:$C$' + (ROSTER_ROWS + 1) + ',$B' + r +
      ',Roster!$E$2:$E$' + (ROSTER_ROWS + 1) + ',">="&$D' + r + '))');
    sheet.getRange(r, 6).setFormula('=IF($A' + r + '="","",MAX(0,$C' + r + '-$E' + r + '))');
    sheet.getRange(r, 7).setFormula(
      '=IF($A' + r + '="","",COUNTIFS(Roster!$B$2:$B$' + (ROSTER_ROWS + 1) + ',$A' + r +
      ',Roster!$C$2:$C$' + (ROSTER_ROWS + 1) + ',$B' + r +
      ',Roster!$K$2:$K$' + (ROSTER_ROWS + 1) + ',"Active"))');
  }
  sheet.getRange(2, 4, rows.length, 1).setNumberFormat('d mmm yyyy');
  var cf = SpreadsheetApp.newConditionalFormatRule()
    .whenNumberGreaterThan(0).setBackground('#FCE5CD')
    .setRanges([sheet.getRange(2, 6, rows.length, 1)]).build();
  sheet.setConditionalFormatRules([cf]);
  sheet.getRange(rows.length + 3, 1).setValue(
    'Note: "Additional Hires Needed" = extra hires on top of staff at the Set On date. ' +
    'The count drops automatically as new joiners with a start date on or after Set On land. ' +
    'Active Headcount excludes anyone whose Last Working Day has passed.');
}

/* ---------- Read Me ---------- */
function setupReadMeSheet_(ss) {
  var sheet = getOrCreateSheet_(ss, 'Read Me');
  sheet.clear();
  var lines = [
    ['HOW THIS WORKS'],
    [''],
    ['ROSTER: one row per person. Fill columns A-J only (navy text). Columns K-O compute automatically.'],
    ['  - New joiners arrive via the New Joiner form - no need to type rows by hand.'],
    ['  - Full-time: leave Term End Date blank. Probation flags automatically for 3 months from start.'],
    ['  - Resignation: enter Notice Served Date. Last Working Day = served date + notice period.'],
    ['  - Resignation during probation: Last Working Day = the same day (no notice protection).'],
    ['  - Interns / part-time: Term End Date drives the exit. Set Intern Status to "Extension likely" or "Converting" to suppress the alarm - the system nudges you before that date lapses.'],
    ['  - When someone leaves, leave the row in place: Status flips to "Exited" and they drop out of headcount automatically.'],
    [''],
    ['REQUIREMENTS: "Additional Hires Needed" = extra hires beyond current staff. When you agree a new number, update Set On to that day.'],
    [''],
    ['SETTINGS: every rule (lead time, probation, notice defaults, reminder hour) is a value here - no formulas to edit.'],
    [''],
    ['DASHBOARD: open the web app link. It recomputes from this sheet every time it opens.'],
    [''],
    ['Daily at the hour set in Settings, the system emails when an alert turns red or amber, and when a suppressed intern record needs a decision.'],
    [''],
    ['Delete the SAMPLE rows once real data is in. Built June 2026 by the Programming Team + Claude.']
  ];
  sheet.getRange(1, 1, lines.length, 1).setValues(lines);
  sheet.getRange(1, 1).setFontWeight('bold');
  sheet.setColumnWidth(1, 900);
}

/* ---------- New-joiner Form ---------- */
function setupForm_(ss) {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('FORM_ID')) return;   // already created

  var form = FormApp.create('New joiner — Programming Team');
  form.setDescription(
    'One entry per new person, at onboarding. The roster updates itself.\n' +
    'Resignations, extensions and status changes are edited directly in the Roster sheet.');
  form.setCollectEmail(false);

  form.addTextItem().setTitle('Name').setRequired(true);
  form.addListItem().setTitle('Centre').setChoiceValues(CENTRES).setRequired(true);
  form.addListItem().setTitle('Type').setChoiceValues(TYPES).setRequired(true);
  form.addTextItem().setTitle('Role')
      .setHelpText('e.g. Facilitator, Ops. Leave blank if undecided.');
  form.addDateItem().setTitle('Start date').setRequired(true);
  form.addDateItem().setTitle('Term end date')
      .setHelpText('Interns and part-time only. The date the term ends as agreed today.');
  form.addListItem().setTitle('Intern / part-time status').setChoiceValues(INTERN_STATUSES)
      .setHelpText('Leave blank for full-time. "Extension likely" and "Converting" suppress the exit alarm.');
  form.addParagraphTextItem().setTitle('Notes')
      .setHelpText('Anything worth remembering - schedule (e.g. weekends only), context, caveats.');

  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  props.setProperty('FORM_ID', form.getId());
}

function getFormUrl() {
  var id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  return id ? FormApp.openById(id).getPublishedUrl() : '(form not created yet)';
}

/* ---------- Triggers ---------- */
function setupTriggers_(ss) {
  var existing = ScriptApp.getProjectTriggers().map(function(t) { return t.getHandlerFunction(); });
  if (existing.indexOf('onNewJoiner') === -1) {
    ScriptApp.newTrigger('onNewJoiner').forSpreadsheet(ss).onFormSubmit().create();
  }
  if (existing.indexOf('sendDailyReminders') === -1) {
    var hour = Number(getSettings().REMINDER_HOUR) || 8;
    ScriptApp.newTrigger('sendDailyReminders').timeBased().everyDays(1).atHour(hour).create();
  }
}

/* ---------- Form submit handler ----------
   The linked form writes raw responses to its own "Form Responses"
   tab (kept as the untouched capture record); this copies each one
   into the first empty Roster row, applying notice-period defaults.
*/
function onNewJoiner(e) {
  var v = e.namedValues || {};
  var get = function(key) { return (v[key] && v[key][0]) ? String(v[key][0]).trim() : ''; };

  var type = get('Type');
  var settings = getSettings();
  var noticeMonths = (type === 'Full-time') ? Number(settings.NOTICE_FT_MONTHS)
                   : (type === 'Part-time') ? Number(settings.NOTICE_PT_MONTHS) : 0;

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.ROSTER);
  var names = sheet.getRange(2, 1, ROSTER_ROWS, 1).getValues();
  var row = 2;
  while (row - 2 < names.length && names[row - 2][0] !== '') row++;

  sheet.getRange(row, 1, 1, ROSTER_INPUT_COLS).setValues([[
    get('Name'), get('Centre'), type, get('Role'),
    parseFormDate_(get('Start date')),
    parseFormDate_(get('Term end date')),
    get('Intern / part-time status'),
    '',                // notice served date - never set at onboarding
    noticeMonths,
    get('Notes')
  ]]);
}

/* Form dates arrive as strings like "2026-06-11". */
function parseFormDate_(s) {
  if (!s) return '';
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var d = new Date(s);
  return isNaN(d) ? '' : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
