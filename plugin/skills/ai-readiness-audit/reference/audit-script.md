<!-- Generated from src/ by tools/build-plugin.mjs in the plugin's GitHub repository. Edit src/, not this file. -->

# The AI readiness audit script

Save this as `ai-readiness-audit.mjs` in a temporary folder outside the user's project, then run it with Node.js 18 or newer:

```
node ai-readiness-audit.mjs <site> [page addresses...]
```

It reads public pages only and prints JSON.

```js
// Checks a website for the technical things that keep it out of AI answers.
//   node audit.mjs https://example.com [https://example.com/page ...]
// The first address is the site. Extra addresses are pages to check too
// (the buying pages). Reads public pages only, a few requests per page.
// Prints JSON for Claude to read and turn into a short list of fixes.

import { pathToFileURL } from "node:url";

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
// The user agents AI tools announce. The token is what robots.txt rules name.
const AI_AGENTS = [
  { token: "OAI-SearchBot", tool: "ChatGPT search", kind: "search", ua: "Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)" },
  { token: "ChatGPT-User", tool: "ChatGPT, opening a page for a user", kind: "user", ua: "Mozilla/5.0 (compatible; ChatGPT-User/1.0; +https://openai.com/bot)" },
  { token: "GPTBot", tool: "OpenAI training", kind: "training", ua: "Mozilla/5.0 (compatible; GPTBot/1.1; +https://openai.com/gptbot)" },
  { token: "Claude-SearchBot", tool: "Claude search", kind: "search", ua: "Mozilla/5.0 (compatible; Claude-SearchBot/1.0; +https://www.anthropic.com)" },
  { token: "Claude-User", tool: "Claude, opening a page for a user", kind: "user", ua: "Mozilla/5.0 (compatible; Claude-User/1.0; +https://www.anthropic.com)" },
  { token: "ClaudeBot", tool: "Anthropic training", kind: "training", ua: "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)" },
  { token: "PerplexityBot", tool: "Perplexity search", kind: "search", ua: "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)" },
  { token: "Perplexity-User", tool: "Perplexity, opening a page for a user", kind: "user", ua: "Mozilla/5.0 (compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)" },
];
// Tokens that only exist in robots.txt (no own crawler) or are classic search.
const ROBOTS_ONLY = [
  { token: "Googlebot", tool: "Google Search, including AI Overviews and AI Mode", kind: "search" },
  { token: "Google-Extended", tool: "Gemini apps and Vertex AI training and grounding. Does not affect Google Search or AI Overviews", kind: "training" },
  { token: "Bingbot", tool: "Bing Search, including Copilot answers", kind: "search" },
  { token: "Applebot-Extended", tool: "Apple AI training", kind: "training" },
  { token: "CCBot", tool: "Common Crawl, a public crawl many AI models are trained on", kind: "training" },
];

async function get(url, ua = BROWSER_UA) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": ua, accept: "text/html,application/xhtml+xml,*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    return { status: res.status, url: res.url, headers: res.headers, text };
  } catch (err) {
    return { status: 0, error: String(err.cause?.code || err.message || err).slice(0, 120), text: "", headers: new Headers() };
  }
}

// ---------- robots.txt ----------

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "sitemap") {
      sitemaps.push(value);
      continue;
    }
    if (key === "user-agent") {
      if (!lastWasAgent || !current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "allow" || key === "disallow") current.rules.push({ allow: key === "allow", path: value });
  }
  return { groups, sitemaps };
}

export function ruleMatches(rulePath, path) {
  if (rulePath === "") return false;
  const anchored = rulePath.endsWith("$");
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const pattern = body.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${pattern}${anchored ? "$" : ""}`).test(path);
}

// Returns { allowed, group } for one user agent token and one path.
export function robotsAllows(robots, token, path) {
  const t = token.toLowerCase();
  let groups = robots.groups.filter((g) => g.agents.some((a) => a !== "*" && t.includes(a)));
  let via = token;
  if (groups.length === 0) {
    groups = robots.groups.filter((g) => g.agents.includes("*"));
    via = "*";
  }
  const rules = groups.flatMap((g) => g.rules);
  let best = null;
  for (const r of rules) {
    if (!ruleMatches(r.path, path)) continue;
    const len = r.path.length;
    if (!best || len > best.len || (len === best.len && r.allow)) best = { len, allow: r.allow, rule: r.path };
  }
  return { allowed: best ? best.allow : true, via, rule: best ? `${best.allow ? "Allow" : "Disallow"}: ${best.rule}` : null };
}

// ---------- HTML ----------

function strip(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ");
}

const ENTITIES = {
  nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", ndash: "–", mdash: "—", hellip: "…",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", middot: "·", bull: "•",
  euro: "€", pound: "£", copy: "©", reg: "®", trade: "™", times: "×",
  auml: "ä", ouml: "ö", aring: "å", Auml: "Ä", Ouml: "Ö", Aring: "Å", uuml: "ü", Uuml: "Ü",
  eacute: "é", Eacute: "É", egrave: "è", aelig: "æ", AElig: "Æ", oslash: "ø", Oslash: "Ø", szlig: "ß",
};

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[code] ?? all;
  });
}

function textOf(html) {
  return decode(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

// Prices in the page text: kr, SEK, NOK, DKK, €, EUR, $, USD, £, GBP.
const PRICE = /(?:(?:€|\$|£)\s?\d[\d\s.,]*\d?|\d[\d\s.,]*\s?(?:kr|sek|nok|dkk|eur|usd|gbp|euro|euros|€|:-)(?![a-z]))/gi;

function attr(tag, name) {
  const m = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag);
  return m ? (m[2] ?? m[3]) : null;
}

function metaContent(html, key, value) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if ((attr(tag, key) || "").toLowerCase() === value) return attr(tag, "content");
  }
  return null;
}

function jsonLdTypes(html) {
  const types = new Set();
  const blocks = html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || [];
  let broken = 0;
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node && typeof node === "object") {
      const t = node["@type"];
      if (t) (Array.isArray(t) ? t : [t]).forEach((x) => types.add(String(x)));
      Object.values(node).forEach(walk);
    }
  };
  for (const b of blocks) {
    try {
      walk(JSON.parse(b.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "")));
    } catch {
      broken++;
    }
  }
  return { types: [...types], blocks: blocks.length, broken };
}

function pageFacts(res) {
  const html = res.text || "";
  const clean = strip(html);
  const title = textOf((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || "");
  const rawDescription = metaContent(html, "name", "description");
  const description = rawDescription === null ? null : textOf(rawDescription);
  const robotsMeta = metaContent(html, "name", "robots");
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find((t) => (attr(t, "rel") || "").toLowerCase() === "canonical");
  const hreflangs = (html.match(/<link\b[^>]*hreflang[^>]*>/gi) || []).map((t) => attr(t, "hreflang"));
  const lang = attr((/<html\b[^>]*>/i.exec(html) || [""])[0], "lang");
  const h1s = (clean.match(/<h1\b[\s\S]*?<\/h1>/gi) || []).map(textOf).filter(Boolean);
  const body = (/<body\b[\s\S]*<\/body>/i.exec(clean) || [clean])[0];
  const iframes = (body.match(/<iframe\b[^>]*>/gi) || []).map((t) => attr(t, "src")).filter(Boolean);
  const navHtml = (body.match(/<(nav|header)\b[\s\S]*?<\/\1>/gi) || []).join(" ");
  const navLinks = [];
  for (const m of navHtml.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)) {
    const href = attr(m[0], "href");
    const label = textOf(m[0]);
    if (!href || !label || href.startsWith("#") || /^(mailto|tel|javascript):/i.test(href)) continue;
    let abs;
    try {
      abs = new URL(href, res.url || undefined).href;
    } catch {
      continue;
    }
    if (!navLinks.some((l) => l.href === abs)) navLinks.push({ label: label.slice(0, 60), href: abs });
  }
  const main = (/<main\b[\s\S]*?<\/main>/i.exec(body) || [null])[0];
  const content = (main || body).replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ");
  const text = textOf(content);
  const words = text ? text.split(" ").length : 0;
  return {
    status: res.status,
    finalUrl: res.url,
    error: res.error,
    xRobotsTag: res.headers.get("x-robots-tag"),
    title,
    titleLength: title.length,
    description,
    descriptionLength: description ? description.length : 0,
    robotsMeta,
    noindex: /noindex/i.test(`${robotsMeta || ""} ${res.headers.get("x-robots-tag") || ""}`),
    canonical: canonicalTag ? attr(canonicalTag, "href") : null,
    lang,
    hreflang: hreflangs,
    h1: h1s,
    // The first heading in the page content (not the menu, header or footer).
    firstHeading: (content.match(/<h[1-6]\b[\s\S]*?<\/h[1-6]>/gi) || []).map(textOf).find(Boolean) || null,
    hasMainElement: Boolean(main),
    wordsWithoutJavaScript: words,
    iframes,
    openingText: text.slice(0, 800),
    priceMentions: [...new Set((text.match(PRICE) || []).map((x) => x.trim()))].slice(0, 10),
    navLinks: navLinks.slice(0, 30),
    structuredData: jsonLdTypes(html),
  };
}

// ---------- run ----------

async function main() {
  const START = process.argv[2];
  if (!START) {
    console.error("Usage: node audit.mjs <site url> [page urls...]");
    process.exit(1);
  }
  const site = new URL(START.includes("://") ? START : `https://${START}`);
  const origin = site.origin;
  const pages = [site.href, ...process.argv.slice(3)].map((p) => new URL(p, origin).href);

  const robotsRes = await get(`${origin}/robots.txt`);
  const robotsText = robotsRes.status === 200 && !/<html/i.test(robotsRes.text.slice(0, 500)) ? robotsRes.text : "";
  const robots = parseRobots(robotsText);

  const robotsReport = {
    found: Boolean(robotsText),
    status: robotsRes.status,
    sitemapsListed: robots.sitemaps,
    agents: [...AI_AGENTS, ...ROBOTS_ONLY].map(({ token, tool, kind }) => {
      const perPage = pages.map((p) => ({ page: new URL(p).pathname, ...robotsAllows(robots, token, new URL(p).pathname) }));
      return { token, tool, kind: kind || null, blockedPages: perPage.filter((x) => !x.allowed), via: perPage[0].via };
    }),
  };

  // Does the server or a firewall treat AI user agents differently? Same page,
  // browser user agent first, then each AI one.
  const home = await get(site.href);
  const firewall = { browser: { status: home.status, bytes: home.text.length }, ai: [] };
  for (const a of AI_AGENTS) {
    const r = await get(site.href, a.ua);
    firewall.ai.push({
      token: a.token,
      status: r.status,
      bytes: r.text.length,
      error: r.error || null,
      looksBlocked:
        r.status === 0 ||
        [401, 403, 406, 429, 503].includes(r.status) ||
        (home.status === 200 && r.status !== 200) ||
        /captcha|challenge-platform|cf-chl|access denied|attention required/i.test(r.text.slice(0, 5000)),
    });
  }

  // Sitemap: from robots.txt, else /sitemap.xml. A sitemap index is followed
  // one level down (up to 25 child sitemaps).
  const sitemapUrl = robots.sitemaps[0] || `${origin}/sitemap.xml`;
  const sm = await get(sitemapUrl);
  let sitemap = { url: sitemapUrl, status: sm.status, found: false };
  const isSitemap = (r) => r.status === 200 && /<(urlset|sitemapindex)/i.test(r.text);
  const locsOf = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decode(m[1]));
  const lastmodsOf = (xml) => [...xml.matchAll(/<url>[\s\S]*?<\/url>/gi)]
    .map((u) => (/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i.exec(u[0]) || [])[1])
    .filter(Boolean);
  const samePage = (a, b) => {
    try {
      const x = new URL(a);
      const y = new URL(b);
      const norm = (u) => u.pathname.replace(/\/+$/, "") || "/";
      return x.hostname.replace(/^www\./, "") === y.hostname.replace(/^www\./, "") && norm(x) === norm(y);
    } catch {
      return false;
    }
  };
  if (isSitemap(sm)) {
    const isIndex = /<sitemapindex/i.test(sm.text);
    let pageUrls = [];
    let lastmods = [];
    const children = [];
    if (isIndex) {
      for (const child of locsOf(sm.text).slice(0, 25)) {
        const c = await get(child);
        children.push({ url: child, status: c.status });
        if (isSitemap(c) && !/<sitemapindex/i.test(c.text)) {
          pageUrls.push(...locsOf(c.text));
          lastmods.push(...lastmodsOf(c.text));
        }
      }
    } else {
      pageUrls = locsOf(sm.text);
      lastmods = lastmodsOf(sm.text);
    }
    lastmods.sort();
    sitemap = {
      url: sitemapUrl,
      status: 200,
      found: true,
      isIndex,
      childSitemaps: isIndex ? children : undefined,
      pageUrls: pageUrls.length,
      newestLastmod: lastmods.at(-1) || null,
      checkedPagesListed: pages.map((p) => ({ page: new URL(p).pathname, listed: pageUrls.some((l) => samePage(l, p)) })),
    };
  }

  const llms = await get(`${origin}/llms.txt`);
  const llmsTxt = { found: llms.status === 200 && !/<html/i.test(llms.text.slice(0, 500)), status: llms.status };

  const pageReports = [];
  for (const p of pages) {
    const r = p === site.href ? home : await get(p);
    pageReports.push({ page: p, ...pageFacts(r) });
  }

  console.log(
    JSON.stringify(
      { site: origin, checkedAt: new Date().toISOString(), robots: robotsReport, firewall, sitemap, llmsTxt, pages: pageReports },
      null,
      2,
    ),
  );
}

// Runs only when started as a script, so the tests can import the functions.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
```
