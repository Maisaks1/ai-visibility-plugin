// Tests for the plugin's scripts. No dependencies: `npm test` (Node 23.6+,
// which can import the TypeScript template directly).

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseRobots, robotsAllows } from "../src/audit.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const plugin = path.join(root, "plugin");
let passed = 0;
const test = async (name, fn) => {
  await fn();
  passed++;
  console.log(`ok  ${name}`);
};

await test("crawler lists in ai-log.ts and the log counter match crawlers.json", () => {
  const json = JSON.parse(fs.readFileSync(path.join(src, "crawlers.json"), "utf8"));
  for (const file of ["ai-log.ts", "count-ai-visits-in-logs.mjs"]) {
    const code = fs.readFileSync(path.join(src, file), "utf8");
    const list = [...code.matchAll(/\["([^"]+)", "(user|search|training)"\]/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(list, json.crawlers, file);
    for (const site of json.aiSites) assert.ok(code.includes(`"${site}"`), `${file} misses ${site}`);
    for (const [k, v] of Object.entries(json.utmNames)) assert.ok(code.includes(`${k}: "${v}"`), `${file} misses utm ${k}`);
  }
});

await test("classifyVisit sorts crawlers, clicks and ordinary visits", async () => {
  const { classifyVisit } = await import(path.join(src, "ai-log.ts"));
  const req = (url, headers = {}, method = "GET") => ({
    method,
    url,
    headers: { get: (n) => headers[n.toLowerCase()] ?? null },
  });
  assert.deepEqual(classifyVisit(req("https://x.se/p", { "user-agent": "Mozilla/5.0; ChatGPT-User/1.0" })), {
    kind: "user", source: "ChatGPT-User", path: "/p", detail: "",
  });
  assert.equal(classifyVisit(req("https://x.se/", { "user-agent": "OAI-SearchBot/1.0" })).kind, "search");
  assert.equal(classifyVisit(req("https://x.se/", { "user-agent": "cohere-ai" })).source, "cohere");
  assert.deepEqual(classifyVisit(req("https://x.se/a?utm_source=chatgpt.com", { "sec-fetch-dest": "document" })), {
    kind: "click", source: "chatgpt.com", path: "/a", detail: "utm",
  });
  assert.equal(classifyVisit(req("https://x.se/a", { referer: "https://www.perplexity.ai/search" })).source, "perplexity.ai");
  assert.equal(classifyVisit(req("https://x.se/a?utm_source=chatgpt.com", { "sec-fetch-dest": "empty" })), null);
  assert.equal(classifyVisit(req("https://x.se/a", { "user-agent": "Mozilla/5.0 Chrome" })), null);
  assert.equal(classifyVisit(req("https://x.se/a", { "user-agent": "GPTBot" }, "POST")), null);
});

await test("robots.txt: specific groups, longest match, wildcards", () => {
  const robots = parseRobots(
    [
      "User-agent: *",
      "Disallow: /private/",
      "",
      "User-agent: GPTBot",
      "User-agent: CCBot",
      "Disallow: /",
      "",
      "User-agent: OAI-SearchBot",
      "Disallow: /",
      "Allow: /blog/",
      "Disallow: /*.pdf$",
      "Sitemap: https://x.se/sitemap.xml",
    ].join("\n"),
  );
  assert.deepEqual(robots.sitemaps, ["https://x.se/sitemap.xml"]);
  assert.equal(robotsAllows(robots, "GPTBot", "/").allowed, false);
  assert.equal(robotsAllows(robots, "CCBot", "/blog/x").allowed, false);
  assert.equal(robotsAllows(robots, "ClaudeBot", "/").allowed, true);
  assert.equal(robotsAllows(robots, "ClaudeBot", "/private/a").allowed, false);
  assert.equal(robotsAllows(robots, "ClaudeBot", "/").via, "*");
  assert.equal(robotsAllows(robots, "OAI-SearchBot", "/").allowed, false);
  assert.equal(robotsAllows(robots, "OAI-SearchBot", "/blog/post").allowed, true);
  assert.equal(robotsAllows(robots, "OAI-SearchBot", "/blog/file.pdf").allowed, false);
  assert.equal(robotsAllows(parseRobots(""), "GPTBot", "/").allowed, true);
  assert.equal(robotsAllows(parseRobots("User-agent: *\nDisallow:"), "GPTBot", "/").allowed, true);
});

await test("count-ai-visits-in-logs counts kinds, skips files, reports blocks, hides IPs", () => {
  const log = [
    '203.0.113.7 - - [10/Dec/2026:10:00:00 +0100] "GET /events HTTP/1.1" 200 512 "-" "Mozilla/5.0; ChatGPT-User/1.0; +https://openai.com/bot"',
    '203.0.113.7 - - [10/Dec/2026:10:00:01 +0100] "GET /events HTTP/1.1" 200 512 "-" "Mozilla/5.0; ChatGPT-User/1.0"',
    '198.51.100.2 - - [11/Dec/2026:10:00:00 +0100] "GET /pricing?utm_source=chatgpt.com HTTP/1.1" 200 900 "-" "Mozilla/5.0 Safari"',
    '198.51.100.3 - - [11/Dec/2026:11:00:00 +0100] "GET /logo.png HTTP/1.1" 200 900 "https://chatgpt.com/" "Mozilla/5.0 Safari"',
    '192.0.2.9 - - [12/Dec/2026:10:00:00 +0100] "GET / HTTP/1.1" 403 0 "-" "Mozilla/5.0 (compatible; OAI-SearchBot/1.0)"',
    '192.0.2.9 - - [12/Dec/2026:10:00:00 +0100] "GET / HTTP/1.1" 200 100 "-" "GPTBot/1.1"',
    '192.0.2.10 - - [13/Dec/2026:10:00:00 +0100] "GET / HTTP/1.1" 200 100 "-" "Mozilla/5.0 Chrome"',
    "not a log line",
  ].join("\n");
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aivis-")), "access.log");
  fs.writeFileSync(file, log);
  const out = execFileSync("node", [path.join(src, "count-ai-visits-in-logs.mjs"), file], { encoding: "utf8" });
  const r = JSON.parse(out);
  assert.deepEqual(r.totals, { user: 2, search: 0, training: 1, click: 1 });
  assert.deepEqual(r.blocked, [{ tool: "OAI-SearchBot", status: "403", hits: 1 }]);
  assert.deepEqual(r.byPage[0], { kind: "user", tool: "ChatGPT-User", page: "/events", hits: 2 });
  assert.equal(r.linesNotUnderstood, 1);
  assert.deepEqual(r.period, { from: "2026-12-10", to: "2026-12-13" });
  assert.ok(!/203\.0\.113|198\.51\.100|192\.0\.2/.test(out), "an IP address was printed");
  const ranged = JSON.parse(
    execFileSync("node", [path.join(src, "count-ai-visits-in-logs.mjs"), "--from", "2026-12-11", file], { encoding: "utf8" }),
  );
  assert.deepEqual(ranged.totals, { user: 0, search: 0, training: 1, click: 1 });
});

await test("no real secrets or private addresses in the plugin", () => {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if ([".git", "node_modules", "test"].includes(e.name)) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(root);
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    assert.ok(!/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}/.test(text), `${f} has a real Apps Script address`);
    assert.ok(!/["'][0-9a-f]{32}["']/.test(text), `${f} has something that looks like a secret`);
  }
});

await test("plugin reference files are built from src", () => {
  execFileSync("node", [path.join(root, "tools/build-plugin.mjs"), "--check"], { stdio: "pipe" });
});

await test("plugin folder holds only files the directory accepts", () => {
  const ok = /\.(md|json|txt|png|jpe?g|gif|webp|ico)$|(^|\/)(LICENSE|README|\.gitignore)$/i;
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)],
    );
  let bytes = 0;
  for (const f of walk(plugin)) {
    const rel = path.relative(plugin, f);
    assert.ok(ok.test(rel), `not allowed in the plugin: ${rel}`);
    if (/\.(png|jpe?g|gif|webp|ico)$/i.test(rel)) continue;
    const text = fs.readFileSync(f, "utf8");
    bytes += Buffer.byteLength(text);
    assert.ok(!text.startsWith("#!"), `${rel} starts with #!`);
    assert.ok(!text.includes("\0"), `${rel} has a NUL byte`);
    if (rel.endsWith(".json")) JSON.parse(text);
  }
  assert.ok(bytes < 500 * 1024, `plugin text files are ${bytes} bytes, over 500 KiB`);
  const manifest = JSON.parse(fs.readFileSync(path.join(plugin, ".claude-plugin/plugin.json"), "utf8"));
  const allowed = new Set(["name", "version", "description", "author", "homepage", "repository", "license", "keywords", "icon", "displayName", "documentationUrl", "supportUrl", "privacyPolicyUrl", "categories", "tags", "contributors", "skills", "commands", "agents", "hooks", "mcpServers", "userConfig", "_comment", "$comment"]);
  for (const key of Object.keys(manifest)) assert.ok(allowed.has(key), `plugin.json field ${key}`);
});

console.log(`\n${passed} tests passed`);
