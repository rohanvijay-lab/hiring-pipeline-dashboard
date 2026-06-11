/* ============================================================
   Hiring Pipeline — Logic.gs
   Single source of computation. The web app (Code.gs), the
   reminders (Reminders.gs) and the sheet formulas written by
   Setup.gs all follow the rules in this file.

   If a rule changes: edit it here, then run setupHiringSystem()
   so the Roster formulas are rewritten to match.
   ============================================================ */

var SHEETS = {
  ROSTER:       'Roster',
  REQUIREMENTS: 'Requirements',
  SETTINGS:     'Settings'
};

var CENTRES = ['Jayanagar', 'Whitefield'];
var TYPES   = ['Full-time', 'Intern', 'Part-time'];

/* Settings defaults — every value can be overridden on the
   Settings sheet without touching code. */
var DEFAULT_SETTINGS = {
  SEARCH_LEAD_DAYS:          42,   // HR lead time (1 month) + KT overlap (2 weeks)
  AMBER_WINDOW_DAYS:         30,   // "search starts soon" horizon
  PROBATION_MONTHS:          3,
  EXIT_WINDOW_DAYS:          90,   // dashboard exits window
  RECENT_EXIT_WINDOW_DAYS:   60,   // how long an exit stays visible as "recent"
  INTERN_REVIEW_WINDOW_DAYS: 21,   // nudge window before a suppressed intern term lapses
  NOTICE_FT_MONTHS:          2,
  NOTICE_PT_MONTHS:          1,
  REMINDER_EMAILS:           '',   // comma-separated; blank = script owner
  DASHBOARD_VIEWERS:         '',   // comma-separated emails allowed to open the web app; blank = owner only
  REMINDER_HOUR:             8     // daily trigger hour (IST)
};

function getSettings() {
  var out = {};
  for (var k in DEFAULT_SETTINGS) out[k] = DEFAULT_SETTINGS[k];
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.SETTINGS);
  if (!sheet) return out;
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var key = String(rows[i][0] || '').trim();
    if (key && out.hasOwnProperty(key) && rows[i][1] !== '' && rows[i][1] != null) {
      out[key] = rows[i][1];
    }
  }
  return out;
}

/* ---------- Date helpers (all date-only, no time component) ---------- */

function dateOnly(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function todayDate() {
  return dateOnly(new Date());
}

function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + Number(n));
}

/* Month arithmetic matching the sheet's EDATE: day-of-month is
   clamped to the end of the target month (31 Jan + 1 = 28 Feb). */
function addMonths(d, n) {
  var y = d.getFullYear(), m = d.getMonth() + Number(n), day = d.getDate();
  var lastDay = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(day, lastDay));
}

function daysBetween(a, b) {
  return Math.round((dateOnly(b) - dateOnly(a)) / 86400000);
}

function asDate(v) {
  if (v instanceof Date && !isNaN(v)) return dateOnly(v);
  return null;
}

/* ---------- Per-person computation ----------
   person: { name, centre, type, role, startDate, termEndDate,
             internStatus, noticeServedDate, noticeMonths, notes }
   Returns the person extended with:
     probation  'PROBATION (risk)' | 'Confirmed' | 'N/A'
     lwd        Date or null       (Last Working Day)
     searchBy   Date or null       (lwd minus SEARCH_LEAD_DAYS)
     alert      'red' | 'amber' | 'green' | null
     status     'Active' | 'Exited'
*/
function computePerson(p, settings, today) {
  var out = {};
  for (var k in p) out[k] = p[k];

  // Probation: full-time only, within PROBATION_MONTHS of start.
  if (p.type !== 'Full-time') {
    out.probation = 'N/A';
  } else if (p.startDate && addMonths(p.startDate, settings.PROBATION_MONTHS) > today) {
    out.probation = 'PROBATION (risk)';
  } else {
    out.probation = 'Confirmed';
  }

  // Last Working Day.
  out.lwd = null;
  if (p.noticeServedDate) {
    // In probation there is no notice protection: LWD = the day notice is served.
    out.lwd = (out.probation === 'PROBATION (risk)')
      ? p.noticeServedDate
      : addMonths(p.noticeServedDate, p.noticeMonths || 0);
  } else if (p.type !== 'Full-time' && p.termEndDate &&
             p.internStatus !== 'Extension likely' && p.internStatus !== 'Converting') {
    out.lwd = p.termEndDate;
  }

  // Search-start date and alert.
  out.searchBy = out.lwd ? addDays(out.lwd, -settings.SEARCH_LEAD_DAYS) : null;
  out.status = (out.lwd && out.lwd < today) ? 'Exited' : 'Active';

  if (!out.lwd || out.status === 'Exited') {
    out.alert = null;
  } else if (out.searchBy <= today) {
    out.alert = 'red';
  } else if (out.searchBy <= addDays(today, settings.AMBER_WINDOW_DAYS)) {
    out.alert = 'amber';
  } else {
    out.alert = 'green';
  }

  return out;
}

/* ---------- Sheet readers ---------- */

function readRoster() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.ROSTER);
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  var people = [];
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    if (!r[0]) continue;   // column A: Name
    people.push({
      name:             String(r[0]).trim(),
      centre:           String(r[1] || '').trim(),
      type:             String(r[2] || '').trim(),
      role:             String(r[3] || '').trim(),
      startDate:        asDate(r[4]),
      termEndDate:      asDate(r[5]),
      internStatus:     String(r[6] || '').trim(),
      noticeServedDate: asDate(r[7]),
      noticeMonths:     (r[8] === '' || r[8] == null) ? null : Number(r[8]),
      notes:            String(r[9] || '').trim()
    });
  }
  return people;
}

function readRequirements() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.REQUIREMENTS);
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    if (!r[0]) continue;
    rows.push({
      centre:   String(r[0]).trim(),
      type:     String(r[1] || '').trim(),
      required: Number(r[2] || 0),
      setOn:    asDate(r[3])
    });
  }
  return rows;
}

/* ---------- Dashboard payload ----------
   Everything the web app and the reminder emails need, computed
   fresh from the sheet on every call. Dates are serialised as
   display strings; sorting happens here, server-side.
*/
function getDashboardData() {
  var settings = getSettings();
  var today    = todayDate();
  var tz       = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var fmt      = function(d) { return d ? Utilities.formatDate(d, tz, 'd MMM yyyy') : ''; };

  var people = readRoster().map(function(p) {
    // Default notice period by type when the cell is blank.
    if (p.noticeMonths == null) {
      p.noticeMonths = (p.type === 'Full-time') ? settings.NOTICE_FT_MONTHS
                     : (p.type === 'Part-time') ? settings.NOTICE_PT_MONTHS : 0;
    }
    return computePerson(p, settings, today);
  });

  var active = people.filter(function(p) { return p.status === 'Active'; });

  // Hire-next: every predicted upcoming exit, soonest search first.
  var hireNext = active
    .filter(function(p) { return p.lwd; })
    .sort(function(a, b) { return a.searchBy - b.searchBy; })
    .map(function(p) {
      return {
        name: p.name, centre: p.centre, type: p.type, role: p.role,
        lwd: fmt(p.lwd), searchBy: fmt(p.searchBy), alert: p.alert,
        daysUntilSearch: daysBetween(today, p.searchBy),
        daysUntilExit:   daysBetween(today, p.lwd)
      };
    });

  // Exits inside the dashboard window.
  var exitsWindow = active.filter(function(p) {
    return p.lwd && daysBetween(today, p.lwd) <= settings.EXIT_WINDOW_DAYS;
  });

  // Probation watchlist.
  var probation = active
    .filter(function(p) { return p.probation === 'PROBATION (risk)'; })
    .map(function(p) {
      return {
        name: p.name, centre: p.centre, role: p.role,
        confirmsOn: fmt(addMonths(p.startDate, settings.PROBATION_MONTHS))
      };
    });

  // Interns/PT whose alarm is suppressed but whose term is about to lapse —
  // the record needs a decision (extend the date, convert, or confirm exit).
  var internsToReview = active
    .filter(function(p) {
      return p.type !== 'Full-time' && p.termEndDate &&
             (p.internStatus === 'Extension likely' || p.internStatus === 'Converting') &&
             daysBetween(today, p.termEndDate) <= settings.INTERN_REVIEW_WINDOW_DAYS;
    })
    .map(function(p) {
      return { name: p.name, centre: p.centre, status: p.internStatus,
               termEnd: fmt(p.termEndDate), lapsed: p.termEndDate < today };
    });

  // Recent exits — stay visible so a missed backfill is not silent.
  var recentExits = people
    .filter(function(p) {
      return p.status === 'Exited' &&
             daysBetween(p.lwd, today) <= settings.RECENT_EXIT_WINDOW_DAYS;
    })
    .sort(function(a, b) { return b.lwd - a.lwd; })
    .map(function(p) { return { name: p.name, centre: p.centre, type: p.type, lwd: fmt(p.lwd) }; });

  // Requirements: "required" = ADDITIONAL hires beyond staff at the time the
  // requirement was set. Gap shrinks as new joiners (start date >= set-on) land.
  var requirements = readRequirements().map(function(req) {
    var hiredSince = active.filter(function(p) {
      return p.centre === req.centre && p.type === req.type &&
             p.startDate && req.setOn && p.startDate >= req.setOn;
    }).length;
    var currentActive = active.filter(function(p) {
      return p.centre === req.centre && p.type === req.type;
    }).length;
    return {
      centre: req.centre, type: req.type, required: req.required,
      setOn: fmt(req.setOn), hiredSince: hiredSince,
      stillToHire: Math.max(0, req.required - hiredSince),
      active: currentActive
    };
  });

  var centres = CENTRES.map(function(c) {
    return {
      name: c,
      rows: requirements.filter(function(r) { return r.centre === c; }),
      activeTotal: active.filter(function(p) { return p.centre === c; }).length,
      exitsWindow: exitsWindow.filter(function(p) { return p.centre === c; }).length
    };
  });

  return {
    asOf: fmt(today),
    settings: {
      searchLeadDays: Number(settings.SEARCH_LEAD_DAYS),
      amberWindowDays: Number(settings.AMBER_WINDOW_DAYS),
      exitWindowDays: Number(settings.EXIT_WINDOW_DAYS)
    },
    summary: {
      activeTotal:    active.length,
      exitsWindow:    exitsWindow.length,
      probationCount: probation.length,
      redCount:   hireNext.filter(function(p) { return p.alert === 'red'; }).length,
      amberCount: hireNext.filter(function(p) { return p.alert === 'amber'; }).length
    },
    centres: centres,
    hireNext: hireNext,
    probation: probation,
    internsToReview: internsToReview,
    recentExits: recentExits,
    stillToHireTotal: requirements.reduce(function(s, r) { return s + r.stillToHire; }, 0)
  };
}
