// robots.txt reading for the audit script: groups, longest-match rules,
// and * and $ in paths, as Google and Bing read them.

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

