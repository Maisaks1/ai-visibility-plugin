/**
 * AI visits log: one Google Sheet row per visit from an AI tool.
 *
 * Paste this into the sheet under Extensions > Apps Script and deploy it as
 * a web app (Deploy > New deployment > Web app; Execute as: Me; Who has
 * access: Anyone). The website posts one row here each time an AI tool opens
 * a page, or a person arrives from an AI tool. The summary script asks it
 * for totals.
 *
 * A row is: time, kind, tool, page, how. No personal data.
 *   kind  user      a person asked the AI tool, and it opened the page
 *         search    the AI tool's search index read the page
 *         training  a crawler that collects text for model training
 *         click     a person came to the site from an AI tool
 *
 * SECRET must match AI_LOG_SECRET on the website, so only the website can
 * add rows and only you can read the totals. Replace the placeholder below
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
  if (data.action === "summary") {
    return reply(summary(sheet.getDataRange().getValues(), data.from, data.to));
  }
  if (data.action !== "hit" || KINDS.indexOf(data.kind) === -1) {
    return reply({ ok: false, error: "unknown action" });
  }

  if (sheet.getLastRow() === 0) sheet.appendRow(HEADER);
  sheet.appendRow([new Date(), data.kind, safe(data.source), safe(data.path), safe(data.detail)]);
  return reply({ ok: true });
}

/**
 * Totals for the days from..to (both "yyyy-MM-dd", both included, in the
 * sheet's time zone). Without dates: the last 7 days, ending yesterday.
 */
function summary(rows, from, to) {
  const tz = Session.getScriptTimeZone();
  const day = function (d) {
    return Utilities.formatDate(d, tz, "yyyy-MM-dd");
  };
  const now = new Date();
  if (!to) to = day(new Date(now.getTime() - 86400000));
  if (!from) from = day(new Date(now.getTime() - 7 * 86400000));

  const totals = { user: 0, search: 0, training: 0, click: 0 };
  const tools = {};
  const pages = {};
  let since = null;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    // Skips the header row. Not "instanceof Date": that is false for dates
    // read from a sheet.
    if (Object.prototype.toString.call(r[0]) !== "[object Date]") continue;
    const d = day(r[0]);
    if (since === null || d < since) since = d;
    if (d < from || d > to) continue;
    const kind = String(r[1]);
    if (!(kind in totals)) continue;
    totals[kind]++;
    const t = kind + "\t" + r[2];
    tools[t] = (tools[t] || 0) + 1;
    // Pages only for the two kinds with a person behind them.
    if (kind === "user" || kind === "click") {
      const p = kind + "\t" + r[2] + "\t" + r[3];
      pages[p] = (pages[p] || 0) + 1;
    }
  }

  const list = function (counts, names) {
    return Object.keys(counts)
      .map(function (key) {
        const row = {};
        key.split("\t").forEach(function (value, i) {
          row[names[i]] = value;
        });
        row.hits = counts[key];
        return row;
      })
      .sort(function (a, b) {
        return b.hits - a.hits;
      });
  };

  return {
    ok: true,
    period: { from: from, to: to },
    loggingSince: since,
    totals: totals,
    byTool: list(tools, ["kind", "tool"]),
    byPage: list(pages, ["kind", "tool", "url"]).slice(0, 50),
  };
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
