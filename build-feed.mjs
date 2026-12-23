// Fetches every configured source, filters for relevance, and writes public/feed.json + public/status.json.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { XMLParser } from "fast-xml-parser";

const root = fileURLToPath(new URL("./", import.meta.url));
const cfg = JSON.parse(await readFile(process.env.SOURCES_FILE || root + "sources.json", "utf8"));
const OUT = process.env.OUT_DIR || root;
const UA = "MedicoLegalMatters/1.0 (personal news reader; " + (cfg.contactEmail || "") + ")";
const NOW = Date.now(), MAXAGE = (cfg.maxAgeDays || 150) * 864e5;
const { include, psych, topics } = cfg.keywords;
const UKM = cfg.keywords.uk || [], INTM = cfg.keywords.intl || [];
const xp = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#t" });
const arr = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
const txt = x => (x == null ? "" : typeof x === "object" ? (x["#t"] ?? "") : String(x));
const enc = encodeURIComponent;
const ENT = { "&nbsp;": " ", "&amp;": "&", "&quot;": '"', "&lt;": "<", "&gt;": ">", "&#8217;": "’", "&rsquo;": "’", "&#8211;": "–", "&#8212;": "—", "&#8216;": "‘", "&#8220;": "“", "&#8221;": "”", "&#038;": "&", "&hellip;": "…", "&#8230;": "…" };
const strip = h => txt(h).replace(/<[^>]*>/g, " ").replace(/&[#\w]+;/g, m => ENT[m] ?? " ").replace(/The post .* appeared first on .*$/i, "").replace(/\s+/g, " ").trim();
const clip = (s, n = 300) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "…");
const count = (t, list) => list.reduce((n, k) => n + (t.includes(k) ? 1 : 0), 0);

async function get(url) {
  for (let a = 0; a < 2; a++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/atom+xml,application/rss+xml,application/xml,application/json,text/xml,*/*" }, signal: AbortSignal.timeout(25000), redirect: "follow" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.text();
    } catch (e) { if (a) throw e; await new Promise(r => setTimeout(r, 1500)); }
  }
}

function parseFeed(xml) {
  const j = xp.parse(xml);
  if (j.rss) return arr(j.rss.channel?.item).map(i => ({ title: strip(i.title), url: txt(i.link) || txt(i.guid), date: txt(i.pubDate) || txt(i["dc:date"]), summary: strip(i["content:encoded"] || i.description), origin: i.source ? strip(i.source) : null }));
  if (j.feed) return arr(j.feed.entry).map(e => {
    const l = arr(e.link).find(l => !l["@_rel"] || l["@_rel"] === "alternate") || arr(e.link)[0];
    return { title: strip(e.title), url: l?.["@_href"] || txt(e.id), date: txt(e.updated) || txt(e.published), summary: strip(e.summary || e.content) };
  });
  if (j["rdf:RDF"]) return arr(j["rdf:RDF"].item).map(i => ({ title: strip(i.title), url: txt(i.link), date: txt(i["dc:date"]), summary: strip(i.description) }));
  throw new Error("Not an RSS/Atom feed");
}

const MON = "january february march april may june july august september october november december".split(" ");
function parseHtml(html, f) {
  const base = new URL(f.url), re = new RegExp(f.pattern || "."), host = u => u.hostname.replace(/^www\./, ""), seen = new Set(), out = [];
  for (const m of html.matchAll(/<a\b[^>]*?href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, "&"), base); } catch { continue; }
    if (host(u) !== host(base) || !re.test(u.pathname) || u.pathname.replace(/\/$/, "") === base.pathname.replace(/\/$/, "")) continue;
    const title = strip(m[2]);
    if (title.length < 25 || /^(read more|find out more|view all|next|previous)/i.test(title) || seen.has(u.href)) continue;
    seen.add(u.href);
    const near = strip(html.slice(m.index, m.index + m[0].length + 400));
    const d = near.match(/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/);
    out.push({ title, url: u.href.split("#")[0], date: d ? new Date(Date.UTC(+d[3], MON.indexOf(d[2].toLowerCase()), +d[1])).toISOString() : "", summary: "", dateUnknown: !d });
    if (out.length >= 40) break;
  }
  if (!out.length) throw new Error("No article links found (page layout may have changed)");
  return out;
}
const isoDay = t => new Date(t).toISOString().slice(0, 10);
async function europePmc(q) {
  const query = `(${q}) AND (FIRST_PDATE:[${isoDay(NOW - MAXAGE)} TO ${isoDay(NOW)}])`;
  const u = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${enc(query)}&format=json&pageSize=40&resultType=lite&sort=${enc("P_PDATE_D desc")}`;
  const j = JSON.parse(await get(u));
  return (j.resultList?.result || []).map(r => ({ title: strip(r.title), url: `https://europepmc.org/article/${r.source}/${r.id}`, date: r.firstPublicationDate, summary: [r.authorString, r.journalTitle].filter(Boolean).join(" · "), origin: r.journalTitle || "Europe PMC" }));
}
async function crossref(c) {
  const u = `https://api.crossref.org/works?query.container-title=${enc(c.container)}&filter=from-pub-date:${isoDay(NOW - MAXAGE)}&rows=25&sort=published&order=desc&select=title,URL,container-title,issued,author,abstract&mailto=${enc(cfg.contactEmail || "")}`;
  const j = JSON.parse(await get(u));
  return (j.message?.items || []).filter(i => (i["container-title"]?.[0] || "").toLowerCase() === c.container.toLowerCase()).map(i => {
    const [y, m = 1, d = 1] = i.issued?.["date-parts"]?.[0] || [];
    return { title: strip(i.title?.[0]), url: i.URL, date: y ? new Date(Date.UTC(y, m - 1, d)).toISOString() : "", summary: strip(i.abstract || (i.author || []).map(a => a.family).join(", ")), origin: c.name };
  });
}

// Build the job list
const jobs = [
  ...cfg.feeds.map(f => ({ ...f, load: async () => (f.type === "html" ? parseHtml(await get(f.url), f) : parseFeed(await get(f.url))) })),
  ...cfg.news.map(q => ({ name: "News search: " + q, group: "Discovery", trust: "general", discover: true,
    load: async () => parseFeed(await get(`https://news.google.com/rss/search?q=${enc(q + " when:" + (cfg.newsWindow || "30d"))}&hl=en-GB&gl=GB&ceid=GB:en`)) })),
  ...(cfg.europepmc || []).map((q, i) => ({ name: "Europe PMC search " + (i + 1), group: "Journals", trust: "high", region: "International", load: () => europePmc(q) })),
  ...(cfg.crossref || []).map(c => ({ name: c.name, group: "Journals", trust: "general", region: c.region, load: () => crossref(c) }))
];

const results = [], status = [];
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    try { const raw = await job.load(); results.push({ job, raw }); status.push({ name: job.name, group: job.group, ok: true, fetched: raw.length, kept: 0 }); }
    catch (e) { status.push({ name: job.name, group: job.group, ok: false, fetched: 0, kept: 0, error: String(e.message || e).slice(0, 120) }); }
  }
}));

// Normalise, filter, score, de-duplicate
const normUrl = u => u.replace(/[?&](utm_\w+|fbclid|ref)=[^&]*/g, "").replace(/[/?#]+$/, "");
const byTitle = new Map();
for (const { job, raw } of results) {
  const st = status.find(s => s.name === job.name);
  for (const r of raw) {
    if (!r.title || !r.url) continue;
    let t = Date.parse(r.date); if (isNaN(t)) t = NOW; t = Math.min(t, NOW);
    if (NOW - t > MAXAGE) continue;
    let title = r.title, source = job.name;
    if (job.discover) { source = r.origin || "Web"; if (r.origin) title = title.replace(new RegExp("\\s+[-–]\\s+" + r.origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"), ""); }
    else if (r.origin && job.group === "Journals") source = r.origin;
    const text = (title + " " + r.summary).toLowerCase();
    const score = count(text, include);
    if (job.trust !== "high" && !score) continue;
    const topicList = Object.entries(topics).filter(([, kws]) => count(text, kws)).map(([k]) => k);
    if (job.group === "Journals") topicList.push("Research");
    let host = ""; try { host = new URL(r.url).hostname; } catch {}
    const ukN = count(text, UKM) + (/\.uk$/.test(host) ? 2 : 0), intN = count(text, INTM);
    const region = intN > ukN ? "International" : ukN > intN ? "UK" : (job.region || "UK");
    const item = { id: createHash("sha1").update(normUrl(r.url)).digest("hex").slice(0, 12), title: clip(title, 220), url: r.url, date: new Date(t).toISOString(), source, group: job.group, summary: clip(r.summary), topics: topicList, region, dateUnknown: r.dateUnknown || undefined, psych: count(text, psych) >= 2 || (score && count(text, psych) >= 1 && /psychiatr|mental/.test(text)), score };
    const key = title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 80);
    const prev = byTitle.get(key);
    if (!prev || (prev.group === "Discovery" && job.group !== "Discovery")) { byTitle.set(key, item); if (st) st.kept++; }
  }
}

// Merge with earlier runs so history persists
let old = [];
try { old = JSON.parse(await readFile(OUT + "feed.json", "utf8")).items || []; } catch {}
const oldById = new Map(old.map(i => [i.id, i]));
const merged = new Map();
for (const i of byTitle.values()) { const o = oldById.get(i.id); merged.set(i.id, { ...i, date: i.dateUnknown && o ? o.date : i.date, added: o?.added || new Date(NOW).toISOString() }); }
for (const i of old) if (!merged.has(i.id) && NOW - Date.parse(i.date) <= MAXAGE) merged.set(i.id, i);
const items = [...merged.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 1500);

const okCount = status.filter(s => s.ok).length;
if (!okCount) { console.error("Every source failed; leaving existing feed untouched."); process.exit(1); }
await mkdir(OUT, { recursive: true });
await writeFile(OUT + "feed.json", JSON.stringify({ generated: new Date(NOW).toISOString(), items }));
await writeFile(OUT + "status.json", JSON.stringify(status.sort((a, b) => a.ok - b.ok || a.name.localeCompare(b.name))));
console.log(`Sources OK: ${okCount}/${status.length}. Items: ${items.length} (${items.filter(i => i.psych).length} psychiatry-flagged).`);
for (const s of status.filter(s => !s.ok)) console.log(" ✗", s.name, "-", s.error);
