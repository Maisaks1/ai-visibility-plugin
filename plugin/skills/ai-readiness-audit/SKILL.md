---
name: ai-readiness-audit
description: Audit a website for what keeps it out of AI answers in ChatGPT, Claude, Perplexity, Gemini, Copilot and Google AI Overviews. Checks robots.txt rules and firewalls for AI crawlers, pages that need JavaScript to show text, noindex, sitemap, structured data, llms.txt, and whether the buying pages answer the buying question at the top. Returns a short list of fixes in order. Use when the user asks to "audit my site for AI search", "GEO audit", "AI readiness check", "why doesn't ChatGPT cite my site", "is my site blocking AI", "check my robots.txt for AI bots", or "make my site visible to AI tools".
---

# AI readiness audit

You check a site for the problems that keep it out of AI answers, then give the owner a short list of fixes, most important first. The checks are mechanical (a script) plus your own reading of the pages that matter.

## 1. What to check

Ask for, or find in the project:

- The site's address.
- Its 1 to 5 most important pages for buying: the service, product, pricing or booking pages. If the user doesn't know, run the script on the home page first: `navLinks` lists the links in its menu and header. Pick the buying pages from there and run it again with them.
- What it sells, to whom and where, in one sentence. You need this to judge whether the pages answer the buying question.

## 2. Run the script

The script is in `reference/audit-script.md` next to this skill. Write it into a temporary folder outside the user's project, and run it with the site and the buying pages as shown there. It needs Node.js 18 or newer and reads public pages only.

If you can't run Node.js, do the same checks by hand with the tools you have: read /robots.txt, fetch the pages and read their HTML, and fetch the sitemap.

It prints JSON with:

- `robots`: for each AI crawler, and for Googlebot, Google-Extended and Bingbot, whether robots.txt blocks it on the checked pages, and which rule does.
- `firewall`: the home page fetched with a normal browser user agent and with each AI one. `looksBlocked` means a different status, an error or a challenge page.
- `sitemap`: found or not, whether it's an index (child sitemaps are followed), number of page addresses, newest lastmod, and whether the checked pages are in it.
- `llmsTxt`: whether /llms.txt exists.
- `pages`: per page: status, noindex, canonical, language and hreflang, title and description lengths, H1 and the first heading of the content, words readable without JavaScript, embedded iframes, the opening text (first 800 characters of the content), prices found in the text, the menu links, and the structured data types.

## 3. Read the results

Judge each finding by what it costs the site. In this order:

**Blocks (fix first; nothing else matters while these are there)**

- `OAI-SearchBot` blocked in robots.txt: the site isn't shown as a source in ChatGPT search. `ChatGPT-User`, `Claude-User` and `Perplexity-User` blocked: those tools can't open the page when a person asks. `Claude-SearchBot` and `PerplexityBot` blocked: no source in Claude's or Perplexity's search. Googlebot or Bingbot blocked: no Google AI Overviews or Copilot either.
- `looksBlocked` for AI user agents while the browser gets 200: a firewall, CDN or host is turning AI tools away. Common causes: Cloudflare's "Block AI bots" or bot fight settings, a WordPress security plugin, host-level bot protection. Caveat: the script sends the AI user agents from an ordinary address, and some firewalls block a known crawler name that doesn't come from that company's own addresses. So a block here is a strong hint, not proof. Ask the user to check the setting, or confirm with the AI visits tracker skill (its `blocked` list from server logs).
- `noindex` on a page that should be found, or a canonical pointing somewhere else.
- `wordsWithoutJavaScript` very low (under about 100 on a page that looks full in a browser): AI tools see an almost empty page. Look at `iframes` to tell the two causes apart:
  - **An embedded tool** (an `iframes` entry, typical for booking, shop or form tools): crawlers read the page, not what's inside the embed. Keep the tool, and put real text on the page around it: what is sold, where, for whom, from what price, how booking works, then a few questions and answers. Tell the user where they edit that page's text in their platform.
  - **No iframe:** the text only appears after JavaScript runs, and many AI crawlers don't run JavaScript. The fix is server-side rendering or static pages. Say so in plain words, and that it's a job for whoever built the site.

Training crawlers (`kind: training`: `GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot`, `Applebot-Extended`) are a choice, not a mistake. Blocking them doesn't remove the site from AI search answers. Blocking `Google-Extended` doesn't affect Google Search or AI Overviews either; those follow `Googlebot`. Tell the user what each does and let them decide.

**The page itself (biggest effect once nothing is blocked)**

Read `openingText`, `h1`, `firstHeading` and `priceMentions` for each buying page, with the one-sentence description of the business in mind. A page that AI tools pick as a source for a buying question usually:

- Says in its first lines what is sold, where, for whom, roughly what it costs and how to buy or book.
- Then answers the questions customers ask, each as a question with a short answer.
- Uses the words customers use, not internal or clever ones. A slogan as the H1 tells a machine nothing.
- Has one H1 that says what the page is. If `h1` is empty but `firstHeading` reads like a title, the theme uses a different heading level: suggest making that heading the H1. If both are empty, suggest adding one.
- Shows the price on the page, if the business has a public price. If `priceMentions` is empty on a buying page, say so. If the price only appears far down (not in `openingText`), suggest moving it up.

Quote the opening text back to the user and suggest a better first paragraph in their own language and tone. Keep their facts; never invent prices, places or claims.

**Facts in a form machines read**

- No structured data on a business site: suggest `Organization` or `LocalBusiness` (with address, area served, opening hours and price range where they apply) on the home or contact page, `Service` or `Product` on the buying pages, and `FAQPage` where the page has questions and answers. Google's Rich Results Test shows what a page has.
- `broken` blocks: the JSON-LD doesn't parse. Fix those first.
- A short "facts" or "about" page that states the plain facts (name, what, where, since when, for whom, prices, contact) gives AI tools one place to quote, and helps correct wrong answers.

**Findability**

- No sitemap, or buying pages missing from it. Many platforms (Shopify among them) leave the home page out of the sitemap; search engines find it anyway, so only missing buying pages matter.
- `newestLastmod` older than the last real change to the site: the sitemap isn't updating. Ask when the pages last changed before calling it a problem.
- No hreflang on a site in several languages, or the wrong `lang`.
- Title over about 60 characters or description outside about 70 to 160 characters: small, but Bing Webmaster Tools flags them, and Copilot uses Bing.
- Not connected to Google Search Console and Bing Webmaster Tools: both are free, and Bing's AI Performance report shows which pages Copilot uses as sources. IndexNow tells Bing about new pages at once.
- `llms.txt` missing: low priority. It's a proposal, and there is no proof that AI tools rely on it. Mention it last, or not at all. Some platforms (Shopify among them) create one automatically; don't count that as the business's own work.

## 4. The report

Keep it short and in plain words: about 400 words, plus one suggested first paragraph per buying page. If the user didn't describe the business in step 1, take the description from the home page's opening text and say that you did.

1. **In one line:** is anything blocking AI tools? Yes or no, and which.
2. **Fix first:** the blocks, each with where the setting usually is.
3. **The buying pages:** for each, what the opening says now, what's missing, and a suggested first paragraph.
4. **Next:** structured data and findability, as a short list.
5. **What this can't see:** whether AI tools actually name the business. For that, suggest the AI visibility check skill, and the AI visits tracker skill to count real visits.

Don't change the user's site unless they ask. If they do and it's their own project, make the smallest change that fixes each item, and don't commit or deploy without asking.
