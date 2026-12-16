// Builds the Markdown reference files in plugin/ from the code in src/.
//   node tools/build-plugin.mjs          write the files
//   node tools/build-plugin.mjs --check  exit 1 if they are out of date
//
// The Claude directory only accepts Markdown, text, JSON and images in a
// plugin from unverified publishers, so the code ships inside fenced code
// blocks that Claude writes out when a skill needs it. src/ is the real
// code, and the tests run against it.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8").replace(/^#!.*\n/, "").trimEnd();
const NOTE = "<!-- Generated from src/ by tools/build-plugin.mjs in the plugin's GitHub repository. Edit src/, not this file. -->";

const files = {
  "plugin/skills/ai-visits-tracker/reference/site-code.md": `${NOTE}

# Site code for the AI visits tracker

Two files for a Next.js site. For another framework, port \`classifyVisit\` and \`sendAiLog\` to its middleware and keep the same rules.

## lib/ai-log.ts

Save in the project's lib folder (\`src/lib/ai-log.ts\` or \`lib/ai-log.ts\`).

\`\`\`ts
${read("src/ai-log.ts")}
\`\`\`

## middleware.ts (Next.js 15 and older) or proxy.ts (Next.js 16 and newer)

Save next to the \`app\` folder. Fix the import path to \`ai-log\`. In proxy.ts, rename the function to \`proxy\`.

\`\`\`ts
${read("src/nextjs-middleware.ts")}
\`\`\`
`,

  "plugin/skills/ai-visits-tracker/reference/google-sheet.md": `${NOTE}

# The Google Sheet for the AI visits tracker

## The Apps Script

Paste all of this into the sheet under Extensions > Apps Script, replacing what is there. Replace \`PASTE_YOUR_SECRET_HERE\` with the secret before deploying.

\`\`\`js
${read("src/ai-visits-apps-script.gs")}
\`\`\`

## The Totals tab

Rows go to the first tab. Name that tab \`AI visits\`. Add a second tab named \`Totals\` and paste these two formulas.

In A1, visits by kind and tool, last 30 days:

\`\`\`
=QUERY('AI visits'!A:E, "select B, C, count(A) where A >= date '"&TEXT(TODAY()-30,"yyyy-mm-dd")&"' group by B, C order by count(A) desc label B 'Kind', C 'Tool', count(A) 'Last 30 days'", 1)
\`\`\`

In F1, the pages AI tools opened for people (\`user\`) and the pages people clicked through to (\`click\`), last 30 days:

\`\`\`
=QUERY('AI visits'!A:E, "select B, C, D, count(A) where (B = 'user' or B = 'click') and A >= date '"&TEXT(TODAY()-30,"yyyy-mm-dd")&"' group by B, C, D order by count(A) desc label B 'Kind', C 'Tool', D 'Page', count(A) 'Last 30 days'", 1)
\`\`\`

The formulas show an error until the first row arrives. In a sheet set to a language that uses commas in numbers (Swedish, Finnish, German and others), replace the commas between the formula's arguments with semicolons. Change \`30\` to another number of days if you like.
`,

  "plugin/skills/ai-visits-tracker/reference/log-counter.md": `${NOTE}

# Counting AI visits in server logs

For sites where no code can be added. Save this as \`count-ai-visits.mjs\` in a temporary folder outside the user's project, then run it with Node.js 18 or newer:

\`\`\`
node count-ai-visits.mjs [--from YYYY-MM-DD] [--to YYYY-MM-DD] <log files>
\`\`\`

\`\`\`js
${read("src/count-ai-visits-in-logs.mjs")}
\`\`\`
`,

  "plugin/skills/ai-readiness-audit/reference/audit-script.md": `${NOTE}

# The AI readiness audit script

Save this as \`ai-readiness-audit.mjs\` in a temporary folder outside the user's project, then run it with Node.js 18 or newer:

\`\`\`
node ai-readiness-audit.mjs <site> [page addresses...]
\`\`\`

It reads public pages only and prints JSON.

\`\`\`js
${read("src/audit.mjs")}
\`\`\`
`,

  "plugin/LICENSE": fs.readFileSync(path.join(root, "LICENSE"), "utf8"),
  // The repository README without the part for developers.
  "plugin/README.md": fs.readFileSync(path.join(root, "README.md"), "utf8").split("\n## For developers")[0].trimEnd() + "\n",
};

const check = process.argv.includes("--check");
let stale = 0;
for (const [file, content] of Object.entries(files)) {
  const full = path.join(root, file);
  const now = fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
  if (now === content) continue;
  if (check) {
    console.error(`out of date: ${file}`);
    stale++;
  } else {
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    console.log(`wrote ${file}`);
  }
}
if (check && stale) {
  console.error("Run node tools/build-plugin.mjs");
  process.exit(1);
}
