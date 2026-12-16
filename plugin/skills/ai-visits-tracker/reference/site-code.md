<!-- Generated from src/ by tools/build-plugin.mjs in the plugin's GitHub repository. Edit src/, not this file. -->

# Site code for the AI visits tracker

Two files for a Next.js site. For another framework, port `classifyVisit` and `sendAiLog` to its middleware and keep the same rules.

## lib/ai-log.ts

Save in the project's lib folder (`src/lib/ai-log.ts` or `lib/ai-log.ts`).

```ts
/**
 * AI visits log: counts visits from AI tools that ordinary analytics miss.
 *
 * 1. AI tools opening a page. ChatGPT, Claude, Perplexity and others fetch
 *    pages with a named user agent. Three kinds:
 *    - "user":     a person asked the tool something, and it opened the page
 *                  to answer right now.
 *    - "search":   the tool's own search index reading the page.
 *    - "training": crawlers that collect text for model training.
 * 2. "click": a person arriving from an AI tool, seen by utm_source
 *    (ChatGPT adds utm_source=chatgpt.com) or by the referrer.
 *
 * Each visit becomes one row in a Google Sheet, through the Apps Script in
 * ai-visits-apps-script.gs. A row holds the time, the kind, the tool and the
 * page path. No IP address, no cookie, no query string, and nothing at all
 * for ordinary visitors.
 *
 * Settings (environment variables, never committed):
 *   AI_LOG_URL     the Apps Script web app address
 *   AI_LOG_SECRET  the same secret as in the Apps Script
 * With no address, nothing is sent.
 *
 * Limits: a user agent can be faked, and this does not check IP addresses.
 * Googlebot and Bingbot are left out on purpose: Google Search Console and
 * Bing Webmaster Tools already report them.
 *
 * From the ai-visibility plugin for Claude by Maisa Korhonen (MIT).
 */

const AI_LOG_URL = process.env.AI_LOG_URL || "";
const AI_LOG_SECRET = process.env.AI_LOG_SECRET || "";

export type AiVisit = {
  kind: "user" | "search" | "training" | "click";
  /** The tool: a crawler name such as "ChatGPT-User", or a site such as "chatgpt.com". */
  source: string;
  path: string;
  /** For clicks: "utm" or "referrer". Empty for crawlers. */
  detail: string;
};

// Checked in order. Names are matched anywhere in the user agent, any case.
const CRAWLERS: [name: string, kind: AiVisit["kind"]][] = [
  // A person asked, the tool opens the page now.
  ["ChatGPT-User", "user"],
  ["Claude-User", "user"],
  ["Perplexity-User", "user"],
  ["MistralAI-User", "user"],
  ["meta-externalfetcher", "user"],
  ["DuckAssistBot", "user"],
  ["Gemini-Deep-Research", "user"],
  ["Google-NotebookLM", "user"],
  // The tool's search index.
  ["OAI-SearchBot", "search"],
  ["Claude-SearchBot", "search"],
  ["PerplexityBot", "search"],
  // Training crawlers.
  ["GPTBot", "training"],
  ["ClaudeBot", "training"],
  ["CCBot", "training"],
  ["meta-externalagent", "training"],
  ["Amazonbot", "training"],
  ["Bytespider", "training"],
  ["cohere-", "training"],
];

// Sites whose links mean "this visitor came from an AI tool".
const AI_SITES = [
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
const UTM_NAMES: Record<string, string> = {
  chatgpt: "chatgpt.com",
  openai: "chatgpt.com",
  perplexity: "perplexity.ai",
  gemini: "gemini.google.com",
  copilot: "copilot.microsoft.com",
  claude: "claude.ai",
};

function aiSite(host: string): string | null {
  const h = host.toLowerCase().replace(/^www\./, "");
  return AI_SITES.find((s) => h === s || h.endsWith("." + s)) ?? null;
}

/** Says what kind of AI visit a request is, or null for everything else. */
export function classifyVisit(request: {
  method: string;
  url: string;
  headers: { get(name: string): string | null };
}): AiVisit | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  const path = url.pathname.slice(0, 200);
  const ua = (request.headers.get("user-agent") || "").toLowerCase();

  const crawler = CRAWLERS.find(([name]) => ua.includes(name.toLowerCase()));
  if (crawler) {
    return { kind: crawler[1], source: crawler[0].replace(/-$/, ""), path, detail: "" };
  }

  // People: only a real page load counts, not a framework prefetching the
  // next page in the background. Browsers mark a page load as "document".
  const h = request.headers;
  const dest = h.get("sec-fetch-dest");
  if ((dest && dest !== "document") || /prefetch/i.test(h.get("purpose") || h.get("sec-purpose") || "")) {
    return null;
  }
  const utm = (url.searchParams.get("utm_source") || "").trim();
  if (utm) {
    const site = aiSite(utm.replace(/^https?:\/\//, "").split("/")[0]) ?? UTM_NAMES[utm.toLowerCase()];
    if (site) return { kind: "click", source: site, path, detail: "utm" };
  }
  const referer = h.get("referer");
  if (referer) {
    try {
      const site = aiSite(new URL(referer).hostname);
      if (site) return { kind: "click", source: site, path, detail: "referrer" };
    } catch {
      // Not a URL: ignore.
    }
  }
  return null;
}

/** Sends one visit to the sheet. Never throws: a lost row must not break a page. */
export async function sendAiLog(visit: AiVisit): Promise<void> {
  if (!AI_LOG_URL) return;
  try {
    await fetch(AI_LOG_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: AI_LOG_SECRET, action: "hit", ...visit }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // The sheet was slow or down. Skip this row.
  }
}
```

## middleware.ts (Next.js 15 and older) or proxy.ts (Next.js 16 and newer)

Save next to the `app` folder. Fix the import path to `ai-log`. In proxy.ts, rename the function to `proxy`.

```ts
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { classifyVisit, sendAiLog } from "./lib/ai-log";

/**
 * Notes visits from AI tools (their crawlers, and people clicking through
 * from an AI answer) in the AI visits sheet. See lib/ai-log.ts.
 * The page is served as usual: the note is sent after the response.
 *
 * Next.js 15 and older: save as middleware.ts and keep the name `middleware`.
 * Next.js 16 and newer: save as proxy.ts and rename the function to `proxy`.
 * If the site already has one of these files, add the two lines inside the
 * existing function instead of replacing it.
 */
export function middleware(request: NextRequest, event: NextFetchEvent) {
  const visit = classifyVisit(request);
  if (visit) event.waitUntil(sendAiLog(visit));
  return NextResponse.next();
}

// Pages only: not the API, Next.js files, or anything with a file ending
// (images, sitemap.xml, robots.txt).
export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
```
