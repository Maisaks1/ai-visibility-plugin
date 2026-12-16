<!-- Generated from src/ by tools/build-plugin.mjs in the plugin's GitHub repository. Edit src/, not this file. -->

# Counting AI visits in server logs

For sites where no code can be added. Save this as `count-ai-visits.mjs` in a temporary folder outside the user's project, then run it with Node.js 18 or newer:

```
node count-ai-visits.mjs [--from YYYY-MM-DD] [--to YYYY-MM-DD] <log files>
```

```js
// Counts AI tool visits in web server access logs, for sites where you can't
// add code (WordPress, Squarespace exports, any host that gives you logs).
//
//   node count-ai-visits-in-logs.mjs access.log [more.log access.log.2.gz ...]
//   node count-ai-visits-in-logs.mjs --from 2026-12-01 --to 2026-12-07 access.log
//
// Reads the "combined" log format that Apache, nginx and most hosts use:
//   1.2.3.4 - - [10/Dec/2026:13:55:36 +0100] "GET /page HTTP/1.1" 200 5123 "referer" "user agent"
// Prints JSON: totals by kind, by tool, the pages that AI tools opened for
// people (kind user) and the pages people clicked through to (kind click),
// and how often AI crawlers were turned away (403, 401, 429), which usually
// means a firewall or bot protection is blocking them.
// IP addresses are read past and never printed.

import fs from "node:fs";
import zlib from "node:zlib";
import readline from "node:readline";

// AI tools that name themselves in the user agent. kind: user = a person
// asked the tool and it opened the page now; search = the tool's search
// index; training = a crawler collecting text for model training.
const crawlers = [
  ["ChatGPT-User", "user"],
  ["Claude-User", "user"],
  ["Perplexity-User", "user"],
  ["MistralAI-User", "user"],
  ["meta-externalfetcher", "user"],
  ["DuckAssistBot", "user"],
  ["Gemini-Deep-Research", "user"],
  ["Google-NotebookLM", "user"],
  ["OAI-SearchBot", "search"],
  ["Claude-SearchBot", "search"],
  ["PerplexityBot", "search"],
  ["GPTBot", "training"],
  ["ClaudeBot", "training"],
  ["CCBot", "training"],
  ["meta-externalagent", "training"],
  ["Amazonbot", "training"],
  ["Bytespider", "training"],
  ["cohere-", "training"],
];
// Sites whose links mean "this visitor came from an AI tool".
const aiSites = [
  "chatgpt.com",
  "chat.openai.com",
  "perplexity.ai",
  "gemini.google.com",
  "copilot.microsoft.com",
  "claude.ai",
  "chat.mistral.ai",
  "chat.deepseek.com",
  "grok.com",
  "meta.ai",
  "you.com",
];
// utm_source values written without the site ending.
const utmNames = {
  chatgpt: "chatgpt.com",
  openai: "chatgpt.com",
  perplexity: "perplexity.ai",
  gemini: "gemini.google.com",
  copilot: "copilot.microsoft.com",
  claude: "claude.ai",
};

const args = process.argv.slice(2);
let from = null;
let to = null;
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--from") from = args[++i];
  else if (args[i] === "--to") to = args[++i];
  else files.push(args[i]);
}
if (files.length === 0) {
  console.error("Usage: node count-ai-visits-in-logs.mjs [--from YYYY-MM-DD] [--to YYYY-MM-DD] <log files>");
  process.exit(1);
}

const MONTHS = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
// ip ident user [time] "request" status size "referer" "ua"
const LINE = /^\S+ \S+ \S+ \[(\d{2})\/(\w{3})\/(\d{4}):[^\]]*\] "(\S+) (\S+)[^"]*" (\d{3}) \S+(?: "([^"]*)" "([^"]*)")?/;

function aiSite(host) {
  const h = String(host).toLowerCase().replace(/^www\./, "");
  return aiSites.find((s) => h === s || h.endsWith("." + s)) ?? null;
}

function classify(target, referer, ua) {
  const lowerUa = (ua || "").toLowerCase();
  const crawler = crawlers.find(([name]) => lowerUa.includes(name.toLowerCase()));
  let url;
  try {
    url = new URL(target, "http://site.local");
  } catch {
    return null;
  }
  const page = url.pathname.slice(0, 200);
  if (crawler) return { kind: crawler[1], source: crawler[0].replace(/-$/, ""), page };
  // People: skip files (images, scripts, css), count pages only.
  if (/\.[a-z0-9]{2,5}$/i.test(page) && !/\.html?$/i.test(page)) return null;
  const utm = (url.searchParams.get("utm_source") || "").trim();
  if (utm) {
    const site = aiSite(utm.replace(/^https?:\/\//, "").split("/")[0]) ?? utmNames[utm.toLowerCase()];
    if (site) return { kind: "click", source: site, page };
  }
  if (referer && referer !== "-") {
    try {
      const site = aiSite(new URL(referer).hostname);
      if (site) return { kind: "click", source: site, page };
    } catch {
      // Not a URL.
    }
  }
  return null;
}

const totals = { user: 0, search: 0, training: 0, click: 0 };
const tools = new Map();
const pages = new Map();
const blocked = new Map();
let first = null;
let last = null;
let lines = 0;
let unreadable = 0;

const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);

for (const file of files) {
  let stream = fs.createReadStream(file);
  if (file.endsWith(".gz")) stream = stream.pipe(zlib.createGunzip());
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  for await (const line of rl) {
    lines++;
    const m = LINE.exec(line);
    if (!m) {
      unreadable++;
      continue;
    }
    const [, dd, mon, yyyy, method, target, status, referer, ua] = m;
    const day = `${yyyy}-${MONTHS[mon] || "??"}-${dd}`;
    if ((from && day < from) || (to && day > to)) continue;
    // The period is what the logs cover, not only the days with AI visits.
    if (first === null || day < first) first = day;
    if (last === null || day > last) last = day;
    if (method !== "GET") continue;
    const visit = classify(target, referer, ua);
    if (!visit) continue;
    if (["401", "403", "429"].includes(status) && visit.kind !== "click") {
      bump(blocked, `${visit.source}\t${status}`);
      continue;
    }
    if (!status.startsWith("2") && !status.startsWith("3")) continue;
    totals[visit.kind]++;
    bump(tools, `${visit.kind}\t${visit.source}`);
    if (visit.kind === "user" || visit.kind === "click") bump(pages, `${visit.kind}\t${visit.source}\t${visit.page}`);
  }
}

const list = (map, names) =>
  [...map.entries()]
    .map(([key, hits]) => {
      const row = {};
      key.split("\t").forEach((v, i) => (row[names[i]] = v));
      row.hits = hits;
      return row;
    })
    .sort((a, b) => b.hits - a.hits);

console.log(
  JSON.stringify(
    {
      ok: true,
      period: { from: from || first, to: to || last },
      linesRead: lines,
      linesNotUnderstood: unreadable,
      totals,
      byTool: list(tools, ["kind", "tool"]),
      byPage: list(pages, ["kind", "tool", "page"]).slice(0, 50),
      blocked: list(blocked, ["tool", "status"]),
    },
    null,
    2,
  ),
);
```
