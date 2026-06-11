/* ============================================================
   Hiring Pipeline — Code.gs
   Web app entry point. Deploy as Web App:
     Execute as: Me · Access: Only specific people (share the
     deployment with Pranav and Rohan).
   ============================================================ */

function doGet(e) {
  // Sensitive people data: only the owner plus Settings > DASHBOARD_VIEWERS
  // may open the app, regardless of the deployment's access setting.
  var viewer = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  if (getAllowedViewers_().indexOf(viewer) === -1) {
    return HtmlService.createHtmlOutput(
      '<body style="background:#F5F0EA;font-family:Arial,Helvetica,sans-serif;">' +
      '<div style="max-width:480px;margin:18vh auto 0;text-align:center;color:#4A4A4A;font-size:15px;line-height:1.6;">' +
      '<div style="width:56px;height:4px;background:#E8521A;border-radius:2px;margin:0 auto 16px;"></div>' +
      '<div style="color:#1C1B5E;font-weight:700;font-size:20px;margin-bottom:8px;">This dashboard is restricted</div>' +
      'It holds people data. Ask the owner to add your email to DASHBOARD_VIEWERS on the Settings sheet.' +
      '</div></body>').setTitle('Hiring Pipeline — restricted');
  }
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Hiring Pipeline — .scp')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getAllowedViewers_() {
  var list = String(getSettings().DASHBOARD_VIEWERS || '')
    .split(',')
    .map(function(e) { return e.trim().toLowerCase(); })
    .filter(function(e) { return e; });
  list.push(String(Session.getEffectiveUser().getEmail() || '').toLowerCase());
  return list;
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/* Called from the browser via google.script.run — recomputes the
   whole payload from the sheet, so the dashboard is always current
   on open (all date math is relative to today). */
function getDashboard() {
  return getDashboardData();
}
