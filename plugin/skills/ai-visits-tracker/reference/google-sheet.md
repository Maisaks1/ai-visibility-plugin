<!-- Generated from src/ by tools/build-plugin.mjs in the plugin's GitHub repository. Edit src/, not this file. -->

# The Google Sheet for the AI visits tracker

## The Apps Script

Paste all of this into the sheet under Extensions > Apps Script, replacing what is there. Replace `PASTE_YOUR_SECRET_HERE` with the secret before deploying.

```js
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
```

## The Totals tab

Rows go to the first tab. Name that tab `AI visits`. Add a second tab named `Totals` and paste these two formulas.

In A1, visits by kind and tool, last 30 days:

```
=QUERY('AI visits'!A:E, "select B, C, count(A) where A >= date '"&TEXT(TODAY()-30,"yyyy-mm-dd")&"' group by B, C order by count(A) desc label B 'Kind', C 'Tool', count(A) 'Last 30 days'", 1)
```

In F1, the pages AI tools opened for people (`user`) and the pages people clicked through to (`click`), last 30 days:

```
=QUERY('AI visits'!A:E, "select B, C, D, count(A) where (B = 'user' or B = 'click') and A >= date '"&TEXT(TODAY()-30,"yyyy-mm-dd")&"' group by B, C, D order by count(A) desc label B 'Kind', C 'Tool', D 'Page', count(A) 'Last 30 days'", 1)
```

The formulas show an error until the first row arrives. In a sheet set to a language that uses commas in numbers (Swedish, Finnish, German and others), replace the commas between the formula's arguments with semicolons. Change `30` to another number of days if you like.
