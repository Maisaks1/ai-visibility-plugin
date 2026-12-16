---
name: ai-visibility-check
description: Check how AI tools (ChatGPT, Gemini, Perplexity, Claude, Copilot, Google AI Overviews) answer the questions a business's customers ask before they buy. Records whether the business is named, whether what is said is true, whether its site is a source, which other sites are sources and which competitors are named, saves each run, and compares with the last run. Use when the user asks for an "AI visibility check", "GEO check", "does ChatGPT recommend us", "what does AI say about my company", "are we in AI answers", "AI search audit of our brand", or wants to set up or rerun a monthly AI visibility routine.
---

# AI visibility check

You run a repeatable check of what AI tools say when a customer asks a buying question. The method comes from monthly client work: the same questions every time, a fresh chat for every answer, and counting instead of going by feeling.

Everything is saved in a folder named `ai-visibility/` in the user's current working folder:

- `ai-visibility/questions.json`: the business, the questions and the tools. The template is `questions.example.json` next to this file.
- `ai-visibility/runs/<YYYY-MM-DD>.json`: every answer from one run.
- `ai-visibility/reports/<YYYY-MM-DD>.md`: the short written report for that run.

## 1. First run: set up the questions

If `ai-visibility/questions.json` exists, read it and go to step 2.

Otherwise, ask the user, in one message:

1. The business name, its website, and other names people use for it.
2. What it sells, to whom, and where (city, country, online).
3. The languages its customers use.
4. Three to five competitors they know of (optional).
5. Questions customers ask before they buy, in the customers' own words, if they have them.

Then draft 5 to 10 questions and show them to the user before you save anything:

- **Buying questions** (most of the list): what a customer types when they're ready to choose. "Can you recommend an accounting firm for startups in Malmö?" "Who sells private sauna sessions in Stockholm?" Never put the business's own name in a buying question.
- **Topic questions** (one to three): what the business wants to be a source for. "What does an AI consultant cost in Sweden?"
- **A brand question** (one): "What is <business> and what do they do?" This checks whether what AI tools say is true.
- Write each in the language the customer would use. Ask the same question in each of the customer's languages if the market uses more than one.
- Keep each question short and natural, the way a person types into a chat.

For each question, also note `targetPages`: the page on the site that should be the answer. When a question has no such page, that's a finding in itself.

Save `questions.json` only after the user has approved the questions. Tell them: keep the wording the same from run to run, or the runs can't be compared. To change a question later, retire it (`"active": false`) and add a new id.

## 2. Pick how to ask

**With a browser** (Claude in Chrome or another browser tool is available): ask the questions yourself.

**Without a browser:** give the user the list of questions and the tools. Ask them to paste each answer into the chat, with the sources the tool shows. Then do step 4 from what they paste.

## 3. Ask the questions (browser)

Tools, in this order: ChatGPT, Gemini, Perplexity, Claude, Copilot, Google AI Overview. Skip any the user doesn't care about.

Rules:

- **One question per fresh chat.** Earlier chats change the answer.
- **No personal memory.** If the browser is logged in to the tool, use a temporary or incognito chat when the tool offers one, and note in the run whether the answer was logged in or logged out. Logged-out ChatGPT works with `https://chatgpt.com/?q=<question, URL-encoded>`. Perplexity works with `https://www.perplexity.ai/search?q=<question>`. Google: `https://www.google.com/search?q=<question>&hl=<lang>&pws=0`, and record whether an AI Overview was shown.
- **One tool at a time, one question at a time.** Running several browser agents or tabs in parallel makes browser extensions time out.
- **Wait for the full answer**, including the sources list, before you read it. Open the sources panel if the tool hides it.
- **Never** log in, create an account, accept terms, change settings or solve a CAPTCHA. If a tool asks for any of these, record `"error": "<what it asked for>"` for that tool and move on.
- Close the tabs you opened when you're done.

## 4. Record each answer

For each question and tool, record:

| Field | Meaning |
| --- | --- |
| `q`, `tool` | The question id and tool id. |
| `named` | Is the business named in the answer? `true` / `false`. |
| `position` | If it's named in a list, its place in the list (1 = first). Otherwise `null`. |
| `correct` | If named: is what's said true? `true` / `false` / `null` (not named). Put what was wrong in `note`. |
| `cited` | Is a page on the business's own site among the sources? |
| `citedUrls` | Which of its pages, as paths. |
| `sources` | The domains of all the sources shown, in order. |
| `namedOthers` | For buying questions: the other businesses named, in order. |
| `searched` | Did the tool search the web for this answer, or answer from memory? `true` / `false` / `null` (can't tell). |
| `loggedIn` | Was the tool logged in when it answered? |
| `note` | Anything worth knowing, in one sentence. |

Save the run as `ai-visibility/runs/<today>.json`:

```json
{
  "date": "YYYY-MM-DD",
  "business": "…",
  "tools": ["chatgpt", "gemini", "…"],
  "answers": [{ "q": "q01", "tool": "chatgpt", "named": false, "…": "…" }]
}
```

## 5. Compare and report

Read the previous run in `ai-visibility/runs/`, if there is one. Compare only questions and tools that are in both runs.

Write `ai-visibility/reports/<today>.md`, at most about 300 words, in plain words:

1. **In one line:** the main change since last time, or "first run" if there is none.
2. **Named and cited:** named in X of N answers, cited in Y of N (last run: …). By tool.
3. **Buying questions:** for each, who was named. Which competitors come up most across all answers.
4. **Wrong facts:** anything an AI tool said about the business that isn't true, and where it probably came from (the sources list).
5. **The sources AI tools use:** the domains that come up most. These are the sites to be present on (directories, review sites, lists, media) if the business's own site isn't enough.
6. **Three things to do,** most useful first. Tie each to a finding, for example:
   - Not named and no page answers the question → write one page that answers that buying question in its first lines: what, where, for whom, price, how to buy, then the questions customers ask, each with a short answer.
   - Named, but the site isn't a source → the facts come from other sites: check those and make sure they're correct and current.
   - Competitors named from a list article → ask to be added to that list, or publish an honest comparison of your own.
   - Wrong facts → fix them on the business's own site first (an "about" or facts page written to be quoted), then on the source sites.
   - The tool didn't search the web → it answered from training data, which changes slowly. Being named there comes from being mentioned widely over time.
   - The site was never cited by any tool → run the AI readiness audit skill to rule out technical blocks.

## How to talk about the results

The test answers are a **sample**: one answer per question per tool per run. AI answers change from one ask to the next. Say "in this run's test answers", never "ChatGPT recommends you X% of the time". The first run is a baseline: don't read trends into it. With fewer than about 20 answers, give counts, not percentages.

If the user has set up the AI visits tracker skill, its numbers are counted, not sampled: real visits by AI tools. Keep the two apart in the report.

## Running it again

Rerun monthly, or after publishing pages meant to answer buying questions. A monthly scheduled task works well: same questions, same tools, same order.
