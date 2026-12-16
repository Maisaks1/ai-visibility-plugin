#!/usr/bin/env node
// Prints the AI visits totals from the Google Sheet log, as JSON.
//   node ai-visits-summary.mjs                    last 7 days, ending yesterday
//   node ai-visits-summary.mjs 2026-12-07 2026-12-13
// Needs AI_LOG_URL and AI_LOG_SECRET in the environment (the same values the
// website uses). Asks the Apps Script in the sheet for the totals.
// If the log is not set up or can't be read, prints {"ok": false, "note": ...}.

const url = process.env.AI_LOG_URL;
const secret = process.env.AI_LOG_SECRET;
const [from, to] = process.argv.slice(2);

const out = (o) => console.log(JSON.stringify(o, null, 2));

if (!url || !secret) {
  out({ ok: false, note: "Set AI_LOG_URL and AI_LOG_SECRET first (the same values as on the website)." });
} else {
  let text = "";
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, action: "summary", from, to }),
      signal: AbortSignal.timeout(60000),
    });
    text = await res.text();
    out(JSON.parse(text));
  } catch (err) {
    out({ ok: false, note: `AI visits log could not be read: ${String(err).slice(0, 200)}`, detail: text.slice(0, 200) });
  }
}
