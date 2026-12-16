# AI visibility for Claude

A Claude plugin that shows how AI tools talk about your business, and what to do about it.

More and more people ask ChatGPT, Gemini, Perplexity or Claude before they buy. Most businesses have no idea what those tools say about them. This plugin gives you the routine I use with clients every month, as three skills you can run yourself in Claude.

I'm [Maisa Korhonen](https://maisakorhonen.com). I help marketing teams in Stockholm and Finland get found in AI answers, and I built these skills for my own work first.

## What's inside

| Skill | What it does | Ask Claude |
| --- | --- | --- |
| **AI visibility check** | Asks AI tools the questions your customers ask before they buy. Notes whether you're named, whether what they say is true, which sites they use as sources and who they name instead. Saves each run so you can compare month by month. | "Run an AI visibility check for my business" |
| **AI visits tracker** | Sets up free logging of AI tools on your website: when ChatGPT or Claude opens a page to answer someone's question, when their crawlers read your site, and when someone clicks through from an AI answer. Logs to a Google Sheet. Works for Next.js sites, and for any site where you can download the server logs. | "Set up AI visit tracking on my site" |
| **AI readiness audit** | Checks your site for the things that keep you out of AI answers: AI crawlers blocked in robots.txt or by a firewall, pages that need JavaScript to show text, missing sitemap or structured data, and buying pages that don't answer the buying question at the top. Gives you a short list of fixes in order. | "Audit my site for AI search" |

## Two kinds of numbers

The plugin keeps two kinds of numbers apart, because they mean different things.

- **Counted:** things that really happened. An AI tool opened your page, or a person clicked through from an AI answer. The tracker counts these.
- **Sampled:** the test questions. One answer per question per tool per run. AI answers change from one ask to the next, so this shows who gets named and which sources are used. It doesn't show how often AI tools recommend you overall.

## Install

From the Claude directory: search for "AI visibility kit" and add the plugin.

From GitHub, in Claude Code:

```
/plugin marketplace add Maisaks1/ai-visibility-plugin
/plugin install ai-visibility-kit@maisakorhonen
```

To try it from a local copy:

```
claude --plugin-dir ./ai-visibility-plugin/plugin
```

## What it needs

- **AI visibility check:** works best when Claude can use a browser (Claude in Chrome), so it can ask the AI tools itself. Without a browser, Claude gives you the questions and you paste in the answers.
- **AI visits tracker:** a Google account for the sheet, and either a Next.js site or access to your server's log files.
- **AI readiness audit:** Node.js 18 or newer for the check script. It only reads public pages.

## Privacy

Nothing is sent to me or to any service of mine. This is where data goes:

- **AI visibility check:** your questions go to the AI tools you choose to test (ChatGPT, Gemini, Perplexity, Claude, Copilot, Google), through your own browser. The answers are saved in files in your own working folder. It never logs in to an AI tool, never changes its settings and never solves a CAPTCHA. If a tool asks for a sign-in, it records that and moves on.
- **AI visits tracker:** your website sends one row per AI visit to your own Google Sheet: the time, the kind of visit, the AI tool's name and the page. No IP addresses, cookies, query strings or anything about ordinary visitors. If you count visits from server logs instead, the logs are read on your own computer. They contain visitors' IP addresses, which the script reads past and never prints or stores.
- **AI readiness audit:** reads public pages of the site you name (robots.txt, the sitemap and the pages you choose), like any visitor would.

## Want help?

If you'd rather have someone do this with you, or for your team, see [maisakorhonen.com](https://maisakorhonen.com/ai-visibility-check). I write about what I learn from this work on [my blog](https://maisakorhonen.com/blog).

## License

MIT. Free to use, change and share, as long as the copyright notice stays. See [LICENSE](LICENSE).

## For developers

The plugin itself is in `plugin/`. The Claude directory accepts only Markdown, text, JSON and images in a plugin from an unverified publisher, so the code ships as code blocks in `plugin/skills/*/reference/*.md`, which Claude writes out when a skill needs it.

- `src/`: the real code (the tracker, the log counter, the audit script) and `crawlers.json`, the list of AI tools.
- `tools/build-plugin.mjs`: writes the reference files and the plugin's README and LICENSE from `src/` and this README. Run it after changing `src/`.
- `test/run.mjs`: the tests (`npm test`, Node.js 23.6 or newer). They also check that the reference files are up to date and that the plugin folder holds only files the directory accepts.
