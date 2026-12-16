---
name: ai-visits-tracker
description: Set up free tracking of AI tools on a website, so the owner can see when ChatGPT, Claude or Perplexity open a page to answer someone's question, when AI search and training crawlers read the site, and when people click through from an AI answer. Logs to a Google Sheet for Next.js sites, or counts AI visits in downloaded server access logs for any site. Also reads the totals. Use when the user asks to "track AI visits", "see if ChatGPT visits my site", "log AI crawlers", "track AI bots", "measure traffic from ChatGPT", "which AI tools read my website", or wants the AI visits numbers for a period.
---

# AI visits tracker

Ordinary analytics miss most of what AI tools do on a site. Crawlers don't run analytics scripts, and many clicks from AI answers arrive without a referrer. This skill counts four kinds of visits:

| Kind | What it means | How much it matters |
| --- | --- | --- |
| `user` | A person asked ChatGPT, Claude, Perplexity or another tool something, and the tool opened this page to answer right now. | Most. The closest a site owner can get to "ChatGPT used my page". |
| `click` | A person came to the site from an AI tool (seen by `utm_source` or the referrer). | A lot. These visitors are often close to a decision. |
| `search` | The tool's own search index read the page. | A good sign for being findable. Not a visit. |
| `training` | A crawler collecting text for model training. | Background. Give the total only. |

Nothing about ordinary visitors is stored. No IP addresses, cookies or query strings.

Files next to this skill:

- `crawlers.json`: the AI tools and how each is counted. One list for everything.
- `templates/ai-log.ts`: sorts a request into one of the four kinds and sends it to the sheet.
- `templates/nextjs-middleware.ts`: hooks it into a Next.js site.
- `templates/ai-visits-apps-script.gs`: the script that lives in the Google Sheet.
- `scripts/ai-visits-summary.mjs`: reads the totals from the sheet.
- `scripts/count-ai-visits-in-logs.mjs`: counts AI visits in server access logs, for sites where you can't add code.

## 1. Pick the way that fits the site

Look at the project (if there is one) and ask the user only what you can't see:

- **Next.js site** (`next` in package.json): live logging to a Google Sheet. Go to step 2.
- **Another framework where you can run code on each request** (Astro, SvelteKit, Remix, Nuxt, Express, a Cloudflare Worker): live logging too. Port `classifyVisit` and `sendAiLog` from `templates/ai-log.ts` to that framework's middleware, send the row after the response where the platform allows it (`waitUntil` or equivalent), and keep the same rules. Then steps 2 to 5.
- **No code access** (WordPress without a developer, Squarespace, Wix, a hosted shop): use server logs if the host offers them. Go to step 6.
- **No code and no logs:** say so plainly. The user can still use Google Analytics (Traffic acquisition, Session source, look for chatgpt.com and perplexity.ai) and Bing Webmaster Tools (AI Performance). Recommend those and stop.

## 2. The Google Sheet (the user does this part)

You can't create the sheet or deploy the script for the user: it needs their Google account. Generate the secret, then give them these steps:

1. Generate a secret: `node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"`. Show it once, and tell them to keep it out of git and out of chat logs they share.
2. Create a new Google Sheet named "AI visits".
3. Extensions > Apps Script. Delete what's there and paste the whole of `templates/ai-visits-apps-script.gs`. Replace `PASTE_YOUR_SECRET_HERE` with the secret. Save.
4. Deploy > New deployment > type Web app. Execute as: Me. Who has access: Anyone. Deploy, allow the permissions (the script can only touch this one sheet), and copy the web app address that ends in `/exec`.
5. Send you the address (it's not secret on its own; the secret is what protects the sheet).

"Anyone" access is needed so the website can post rows. The secret stops anyone else from writing rows or reading totals.

## 3. Add the code (Next.js)

1. Copy `templates/ai-log.ts` to the project's lib folder (`src/lib/ai-log.ts` or `lib/ai-log.ts`, whichever the project uses).
2. Check the Next.js version in package.json:
   - 15 or older: create `middleware.ts` next to the `app` folder (in `src/` if the project uses `src/`) from `templates/nextjs-middleware.ts`.
   - 16 or newer: create `proxy.ts` instead and rename the exported function to `proxy`.
   - If the project already has a middleware or proxy file: don't replace it. Add the two lines (`const visit = classifyVisit(request); if (visit) event.waitUntil(sendAiLog(visit));`) inside the existing function, and make sure its matcher still reaches pages.
3. Fix the import path to `ai-log` and run the project's type check or build.
4. Add `AI_LOG_URL` and `AI_LOG_SECRET` to the host's environment variables (on Vercel: Project > Settings > Environment Variables, Production). For local testing, put them in `.env.local` and check that `.env.local` is in `.gitignore`. Never write the secret into a file that gets committed.
5. Don't commit, push or deploy unless the user asks you to.

## 4. Test it

After the site is deployed with the variables set:

```
curl -s -o /dev/null -w "%{http_code}\n" -A "Mozilla/5.0 (compatible; ChatGPT-User/1.0; +https://openai.com/bot)" https://<site>/
```

Within a few seconds, a row with kind `user` and tool `ChatGPT-User` should appear in the sheet. Ask the user to delete that test row afterwards. If no row appears: check the variables are set for production, that the matcher covers the page, and that the web app address ends in `/exec`.

## 5. Read the totals

```
AI_LOG_URL=<address> AI_LOG_SECRET=<secret> node <this skill>/scripts/ai-visits-summary.mjs [from] [to]
```

Dates are YYYY-MM-DD, both included. With no dates it gives the last 7 days, ending yesterday. Take the values from the project's `.env.local` if they're there, instead of asking the user to paste the secret into the chat.

## 6. Count AI visits in server logs (no code)

1. Ask the user to download the access logs from their host for the period they want (often under Logs, Statistics or Raw access logs). `.gz` files are fine.
2. Run `node <this skill>/scripts/count-ai-visits-in-logs.mjs [--from YYYY-MM-DD] [--to YYYY-MM-DD] <files>`.
3. Logs contain visitors' IP addresses. The script never prints them, but the files are personal data: read them only with the script, keep them out of any repo, and tell the user they can delete their copy when done.
4. If `linesNotUnderstood` is close to `linesRead`, the host uses a different log format. Look at one line (with the IP masked) and adapt the pattern in the script.

The output has a `blocked` list: AI crawlers that got 401, 403 or 429. Many hosts and CDNs block AI crawlers by default (for example Cloudflare's AI bot blocking). If `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User` or `PerplexityBot` are blocked, the site can't show up as a source in those tools. Tell the user where the setting usually is, and suggest the AI readiness audit skill.

## How to report the numbers

- Lead with `user` and `click`, and name the pages. Pages AI tools open for real questions tell you what people ask about the business, which is often not what the owner expects.
- Give `search` as a sign of being findable, and `training` as one total.
- Say what this can't see: Gemini and Copilot mostly answer from Google's and Bing's own indexes, so they rarely show up here. Use Google Search Console and Bing Webmaster Tools (AI Performance) for those.
- A crawler name can be faked. Small numbers are normal for small sites, and a week with logging only part of the time isn't a full week: say so instead of comparing.
- These are counted visits. If the user also runs the AI visibility check skill, keep its test answers (a sample) apart from these counts.

## Keeping the list current

AI companies add and rename crawlers. When the user reports an unknown AI user agent, add it to `crawlers.json` and to the `CRAWLERS` list in `templates/ai-log.ts`, with the right kind, and update any copy already in their project.
