// The latest Torghatten Capital posts, from the Substack RSS feed.
const FEED = "https://torghattencapital.substack.com/feed";

const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, " ");
const tag = (item, name) => { const m = item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]).trim() : ""; };

export function parseFeed(xml, limit = 6) {
  const items = String(xml || "").split("<item>").slice(1).map((x) => x.split("</item>")[0]);
  return items.slice(0, limit).map((it) => {
    const date = new Date(tag(it, "pubDate"));
    const text = tag(it, "description").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    return {
      title: tag(it, "title"), link: tag(it, "link"),
      date: Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10),
      summary: text.length > 170 ? text.slice(0, 167).replace(/\s+\S*$/, "") + "…" : text,
    };
  }).filter((p) => p.title && /^https?:\/\//.test(p.link));
}

export async function latestPosts(limit = 6) {
  const res = await fetch(FEED, { headers: { "User-Agent": "Mozilla/5.0 (compatible; TorghattenMembers/1.0)", Accept: "application/rss+xml, application/xml" }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error("feed " + res.status);
  return parseFeed(await res.text(), limit);
}
