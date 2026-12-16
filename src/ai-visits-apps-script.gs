/**
 * AI visits log: one Google Sheet row per visit from an AI tool.
 *
 * Paste this into the sheet under Extensions > Apps Script and deploy it as
 * a web app (Deploy > New deployment > Web app; Execute as: Me; Who has
 * access: Anyone). The website posts one row here each time an AI tool opens
 * a page, or a person arrives from an AI tool. Rows go to the first tab;
 * a "Totals" tab with formulas sums them up.
 *
 * A row is: time, kind, tool, page, how. No personal data.
 *   kind  user      a person asked the AI tool, and it opened the page
 *         search    the AI tool's search index read the page
 *         training  a crawler that collects text for model training
 *         click     a person came to the site from an AI tool
 *
 * SECRET must match AI_LOG_SECRET on the website, so only the website can
 * add rows. Replace the placeholder below
 * with a long random string before you deploy.
 *
 * After changing this script, publish it with Deploy > Manage deployments >
 * edit > New version, so the web app address stays the same.
 *
 * From the ai-visibility plugin for Claude by Maisa Korhonen (MIT).
 *
 * The next line limits the script's permission to this one sheet.
 * @OnlyCurrentDoc
 */

const SECRET = "PASTE_YOUR_SECRET_HERE";
const HEADER = ["Time", "Kind", "Tool", "Page", "How"];
const KINDS = ["user", "search", "training", "click"];

function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: "bad request" });
  }
  if (SECRET === "PASTE_YOUR_SECRET_HERE" || data.secret !== SECRET) {
    return reply({ ok: false, error: "forbidden" });
  }

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (data.action !== "hit" || KINDS.indexOf(data.kind) === -1) {
    return reply({ ok: false, error: "unknown action" });
  }

  if (sheet.getLastRow() === 0) sheet.appendRow(HEADER);
  sheet.appendRow([new Date(), data.kind, safe(data.source), safe(data.path), safe(data.detail)]);
  return reply({ ok: true });
}

// A value starting with = + - or @ would run as a formula in the sheet.
function safe(value) {
  const text = String(value == null ? "" : value).slice(0, 300);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
