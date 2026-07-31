// Scheduled function: pulls the feeds, filters/sorts/dedupes,
// AI-summarises each story (cached), and writes one rundown.json to Netlify Blobs.
// Runs every 5 minutes. The screens read the result via rundown.mjs.

import { getStore } from "@netlify/blobs";
import { XMLParser } from "fast-xml-parser";
import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.CLAUDE_MODEL || "claude-3-5-haiku-latest";
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });

const BIGPHARMA = /\b(pfizer|roche|genentech|novartis|merck|msd|gsk|glaxo|sanofi|astrazeneca|johnson\s*&\s*johnson|j&j|janssen|bristol[\s-]*myers|bms|eli\s*lilly|lilly|abbvie|amgen|gilead|bayer|boehringer|takeda|novo\s*nordisk|biogen|regeneron|vertex|teva|viatris|astellas|daiichi|otsuka|csl|ucb|servier|moderna)\b/i;

const SECTIONS = [
  { id: "biotech", about: true,  dedupeBig: true,
    feeds: [{ url: "https://www.fiercebiotech.com/rss/xml", kind: "life" }] },
  { id: "news", balance: 3,
    feeds: [
      { url: "https://feeds.bbci.co.uk/news/world/rss.xml", kind: "news" },
      { url: "https://feeds.bbci.co.uk/news/rss.xml",       kind: "news" },
      { url: "https://feeds.bbci.co.uk/sport/rss.xml",      kind: "sport" }
    ] },
  { id: "pharma", about: false,
    feeds: [{ url: "https://www.fiercepharma.com/rss/xml", kind: "life" }] }
];

const BROWSER_HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
};

function biggerBBC(u) {
  if (!u) return u;
  if (/ichef\.bbci\.co\.uk/.test(u)) {
    if (/\/\d{2,4}\/cpsprodpb\//.test(u)) return u.replace(/\/\d{2,4}\/cpsprodpb\//, "/1024/cpsprodpb/");
    return u.replace(/\/(news|ace\/[a-z]+)\/\d{2,4}\//, "/$1/1024/");
  }
  return u;
}
function isBig(t) { return BIGPHARMA.test((t.title || "") + " " + (t.desc || "")); }

// Fetch feed XML directly (with a browser-like UA); if the publisher blocks the
// server (Fierce does), fall back through a couple of public read proxies.
async function fetchXml(url) {
  const attempts = [
    url,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
    `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(url)}`
  ];
  for (const u of attempts) {
    try {
      const res = await fetch(u, { headers: BROWSER_HEADERS });
      if (!res.ok) continue;
      const xml = await res.text();
      if (xml && /<(item|entry)[\s>]/i.test(xml)) return xml;   // looks like a real feed
    } catch (e) { /* try next */ }
  }
  return null;
}

function textOf(v) {
  if (v == null) return "";
  if (typeof v === "object") return (v["#text"] || "").toString();
  return v.toString();
}

async function fetchFeed(url, kind) {
  const xml = await fetchXml(url);
  if (!xml) return [];
  const doc = parser.parse(xml);
  let items = doc?.rss?.channel?.item;
  let atom = false;
  if (!items) { items = doc?.feed?.entry; atom = true; }   // Atom fallback
  if (!items) return [];
  if (!Array.isArray(items)) items = [items];

  const host = new URL(url).host.replace("www.", "");
  const src = host.includes("bbc")
    ? (kind === "sport" ? "BBC Sport" : "BBC News")
    : host.split(".")[0].replace(/^./, c => c.toUpperCase());

  return items.map(it => {
    let link = "";
    if (atom) {
      const l = it.link;
      if (Array.isArray(l)) link = (l.find(x => x["@_rel"] === "alternate") || l[0])?.["@_href"] || "";
      else link = l?.["@_href"] || textOf(l);
    } else {
      link = textOf(it.link) || textOf(it.guid);
    }
    let img = null;
    const mt = it["media:thumbnail"] || it["media:content"];
    if (mt) img = (Array.isArray(mt) ? mt[mt.length - 1] : mt)["@_url"] || null;
    if (!img && it.enclosure && /image/.test(it.enclosure["@_type"] || "")) img = it.enclosure["@_url"];

    const rawDate = it.pubDate || it.published || it.updated || it["dc:date"];
    const rawDesc = it.description || it.summary || it["content:encoded"] || it.content || "";

    return {
      title: textOf(it.title).trim(),
      desc: textOf(rawDesc).replace(/<[^>]*>/g, "").trim(),
      date: rawDate ? new Date(rawDate).toISOString() : new Date().toISOString(),
      link: link,
      source: src, kind, image: biggerBBC(img)
    };
  }).filter(x => x.title);
}

// AI summary, cached per-article so we never pay to summarise the same story twice.
async function summarise(item, section, cache) {
  const key = "v1:" + (item.link || item.title);
  const hit = await cache.get(key, { type: "json" });
  if (hit) return hit;

  const wantAbout = section.about;
  const prompt =
`You are writing copy for an internal office news screen at a life sciences recruitment company.
Rewrite the story below as neutral, factual display copy in UK English.

Headline: ${item.title}
Source blurb: ${item.desc}

Return ONLY strict minified JSON with these keys:
"body": a 3-4 sentence summary of about 60-90 words, self-contained, no hype.
${wantAbout ? `"company": the primary company the story is about (short name).
"about": one sentence describing who that company is (sector, focus, HQ if known).
` : ``}"stat": the single most striking figure exactly as written (e.g. "$300M", "89%", "£38m"), or null if none.
No markdown, no commentary.`;

  try {
    const msg = await anthropic.messages.create({ model: MODEL, max_tokens: 500, messages: [{ role: "user", content: prompt }] });
    let txt = msg.content[0].text.trim().replace(/^```(json)?/i, "").replace(/```$/, "").trim();
    const obj = JSON.parse(txt);
    const out = { body: obj.body || item.desc, about: obj.about || null, company: obj.company || null, stat: obj.stat || null };
    await cache.setJSON(key, out);
    return out;
  } catch (e) {
    return { body: item.desc, about: null, company: null, stat: null };
  }
}

async function buildSection(section, cache) {
  let all = [];
  if (section.balance) {
    const byKind = {}, order = [];
    for (const f of section.feeds) {
      const it = await fetchFeed(f.url, f.kind);
      if (!byKind[f.kind]) { byKind[f.kind] = []; order.push(f.kind); }
      byKind[f.kind].push(...it);
    }
    const picks = order.map(k => {
      const seen = new Set();
      const arr = byKind[k].filter(x => { const kk = x.title.toLowerCase(); if (seen.has(kk)) return false; seen.add(kk); return true; });
      arr.sort((a, b) => new Date(b.date) - new Date(a.date));
      return arr.slice(0, section.balance);
    });
    const mx = Math.max(0, ...picks.map(a => a.length));
    for (let i = 0; i < mx; i++) for (const arr of picks) if (arr[i]) all.push(arr[i]);
  } else {
    for (const f of section.feeds) all.push(...await fetchFeed(f.url, f.kind));
    all.sort((a, b) => new Date(b.date) - new Date(a.date));
    if (section.dedupeBig) {
      const small = all.filter(x => !isBig(x)), big = all.filter(x => isBig(x));
      all = small.length >= 4 ? small : small.concat(big);
    }
    all = all.slice(0, 6);
  }

  const items = [];
  for (const it of all) {
    const s = await summarise(it, section, cache);
    items.push({
      title: it.title,
      body: s.body,
      about: section.about ? s.about : null,
      company: section.about ? s.company : null,
      source: it.source,
      date: it.date,
      image: it.image,
      kind: it.kind
    });
  }
  return items;
}

export default async function handler() {
  const store = getStore("newsroom");
  const cache = getStore("summaries");
  const out = { generatedAt: new Date().toISOString(), sections: [] };
  for (const section of SECTIONS) {
    try { out.sections.push({ id: section.id, items: await buildSection(section, cache) }); }
    catch (e) { out.sections.push({ id: section.id, items: [] }); }
  }
  await store.setJSON("rundown", out);
  return new Response(JSON.stringify({ ok: true, at: out.generatedAt, counts: out.sections.map(s => ({ id: s.id, n: s.items.length })) }), { headers: { "content-type": "application/json" } });
}

export const config = { schedule: "*/5 * * * *" };
