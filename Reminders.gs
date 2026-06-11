/* ============================================================
   Hiring Pipeline — Reminders.gs
   Daily check (trigger installed by Setup.gs):
     - emails when anyone's alert ESCALATES to amber or red
       (state is remembered between runs, so no repeat noise)
     - emails when a suppressed intern/part-time record needs a
       decision because its term end is about to lapse
     - every Monday, sends a digest of everything currently open
   Recipients: Settings > REMINDER_EMAILS (blank = script owner).
   ============================================================ */

var ALERT_RANK = { green: 0, amber: 1, red: 2 };

function sendDailyReminders() {
  var data  = getDashboardData();
  var props = PropertiesService.getScriptProperties();
  var prev  = JSON.parse(props.getProperty('ALERT_STATE') || '{}');

  var current = {};
  data.hireNext.forEach(function(p) { current[p.name] = p.alert; });

  var escalations = data.hireNext.filter(function(p) {
    var before = prev[p.name] || 'green';
    return (p.alert === 'red' || p.alert === 'amber') &&
           (ALERT_RANK[p.alert] > ALERT_RANK[before]);
  });

  var prevReviews = JSON.parse(props.getProperty('REVIEW_STATE') || '[]');
  var newReviews = data.internsToReview.filter(function(p) {
    return prevReviews.indexOf(p.name) === -1;
  });

  var isMonday = (new Date()).getDay() === 1;
  var openItems = data.hireNext.filter(function(p) { return p.alert !== 'green'; });

  if (escalations.length || newReviews.length ||
      (isMonday && (openItems.length || data.internsToReview.length))) {
    sendReminderEmail_(data, escalations, newReviews, isMonday, openItems);
  }

  props.setProperty('ALERT_STATE', JSON.stringify(current));
  props.setProperty('REVIEW_STATE', JSON.stringify(
    data.internsToReview.map(function(p) { return p.name; })));
}

function getRecipients_() {
  var setting = String(getSettings().REMINDER_EMAILS || '').trim();
  return setting || Session.getEffectiveUser().getEmail();
}

function sendReminderEmail_(data, escalations, newReviews, isMonday, openItems) {
  var subject;
  var reds = escalations.filter(function(p) { return p.alert === 'red'; });
  if (reds.length) {
    subject = 'Hiring: start the search for ' + reds.map(function(p) { return p.name; }).join(', ');
  } else if (escalations.length) {
    subject = 'Hiring: a search start is approaching';
  } else if (newReviews.length) {
    subject = 'Hiring: an intern record needs a decision';
  } else {
    subject = 'Hiring pipeline - Monday summary';
  }

  var html = emailHtml_(data, escalations, newReviews, isMonday, openItems);
  MailApp.sendEmail({
    to: getRecipients_(),
    subject: subject,
    htmlBody: html
  });
}

function emailHtml_(data, escalations, newReviews, isMonday, openItems) {
  var C = { navy: '#1C1B5E', orange: '#E8521A', charcoal: '#4A4A4A',
            cream: '#F5F0EA', surface: '#FBF8F3',
            red: '#9E2B25', amber: '#C4601A' };

  function personRow(p) {
    var color = p.alert === 'red' ? C.red : C.amber;
    var label = p.alert === 'red' ? 'START SEARCH NOW' : 'Search starts soon';
    return '<tr>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #E2DAC9;color:' + C.navy + ';font-weight:600;">' + p.name + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #E2DAC9;color:' + C.charcoal + ';">' + p.centre + ' - ' + p.type + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #E2DAC9;color:' + C.charcoal + ';">leaves ' + p.lwd + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #E2DAC9;color:' + color + ';font-weight:700;">' + label + ' (' + p.searchBy + ')</td>' +
      '</tr>';
  }

  var parts = [];
  parts.push('<div style="background:' + C.cream + ';padding:32px;font-family:Arial,Helvetica,sans-serif;">');
  parts.push('<div style="width:56px;height:4px;background:' + C.orange + ';border-radius:2px;margin-bottom:16px;"></div>');
  parts.push('<h2 style="color:' + C.navy + ';margin:0 0 4px;font-size:20px;">Hiring pipeline</h2>');
  parts.push('<p style="color:#6B6B6B;font-size:12px;margin:0 0 20px;">As of ' + data.asOf + '</p>');

  if (escalations.length) {
    parts.push('<p style="color:' + C.charcoal + ';font-size:14px;">These searches changed state since yesterday:</p>');
    parts.push('<table style="border-collapse:collapse;background:' + C.surface + ';border-radius:8px;width:100%;">'
               + escalations.map(personRow).join('') + '</table>');
  }

  if (newReviews.length) {
    parts.push('<p style="color:' + C.charcoal + ';font-size:14px;margin-top:20px;">' +
      'These records are marked "Extension likely" or "Converting" and the term end is near - ' +
      'update the term end date, convert them, or set "Confirmed exit":</p><ul>');
    newReviews.forEach(function(p) {
      parts.push('<li style="color:' + C.navy + ';font-size:14px;margin-bottom:4px;">' +
        '<b>' + p.name + '</b> (' + p.centre + ', ' + p.status + ') - term ends ' + p.termEnd +
        (p.lapsed ? ' <span style="color:' + C.red + ';font-weight:700;">already lapsed</span>' : '') + '</li>');
    });
    parts.push('</ul>');
  }

  if (isMonday && openItems.length) {
    parts.push('<p style="color:' + C.charcoal + ';font-size:14px;margin-top:20px;">Everything currently open:</p>');
    parts.push('<table style="border-collapse:collapse;background:' + C.surface + ';border-radius:8px;width:100%;">'
               + openItems.map(personRow).join('') + '</table>');
  }

  parts.push('<p style="color:#6B6B6B;font-size:12px;margin-top:24px;">' +
    'Searches to start now: ' + data.summary.redCount +
    ' - Starting soon: ' + data.summary.amberCount +
    ' - Exits in next ' + data.settings.exitWindowDays + ' days: ' + data.summary.exitsWindow +
    ' - In probation: ' + data.summary.probationCount + '</p>');
  parts.push('<p style="color:#6B6B6B;font-size:12px;">Open the dashboard for the full picture. ' +
    'This is an automated check that runs daily.</p>');
  parts.push('</div>');
  return parts.join('');
}

/* Run once by hand to test the email without waiting for the trigger. */
function testReminderEmail() {
  var data = getDashboardData();
  var open = data.hireNext.filter(function(p) { return p.alert !== 'green'; });
  sendReminderEmail_(data, open, data.internsToReview, true, open);
}
