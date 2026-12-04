// Book covers for Shelf Compass. Looks a book up by title and author on Open
// Library (free, no key), with Google Books as the fallback, and returns the
// URL of a cover image. No database: the API response is cached at the edge.

const UA = process.env.SEC_USER_AGENT || "Torghatten Capital Members' Corner (book covers)";

// "The Little Book That Builds Wealth: The Knockout Formula..." -> "little book that builds wealth"
export function norm(s) {
  return String(s || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[:(].*$/, "").replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ")
    .replace(/^(the|a|an) /, "").replace(/\s+/g, " ").trim();
}
// "Warren Buffett, edited by Lawrence Cunningham" -> "Buffett"; "Adam Smith (George Goodman)" -> "Smith"
export function surname(author) {
  const first = String(author || "").replace(/\(.*?\)/g, "").split(/,| and /)[0].trim();
  const parts = first.split(/\s+/).filter((w) => !/^(jr|sr|ii|iii)\.?$/i.test(w));
  return parts[parts.length - 1] || "";
}

// Picks the Open Library result whose title matches, preferring the most-printed work with a cover.
export function pickOpenLibrary(docs, title, author) {
  const want = norm(title), sn = norm(surname(author));
  const byAuthor = (docs || []).filter((d) => d.cover_i && (!sn || (d.author_name || []).some((a) => norm(a).includes(sn))));
  const most = (a, b) => (b.edition_count || 0) - (a.edition_count || 0);
  const exact = byAuthor.filter((d) => norm(d.title) === want).sort(most);
  const close = byAuthor.filter((d) => norm(d.title).startsWith(want + " ")).sort(most);
  const hit = exact[0] || close[0];
  return hit ? `https://covers.openlibrary.org/b/id/${hit.cover_i}-L.jpg` : null;
}
export function pickGoogle(items, title) {
  const want = norm(title);
  for (const it of items || []) {
    const v = it.volumeInfo || {}, img = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail);
    if (img && norm(v.title) === want) return img.replace(/^http:/, "https:").replace(/&edge=curl/, "");
  }
  return null;
}

async function getJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error("status " + res.status);
  return res.json();
}

export async function findCover(title, author) {
  const sn = surname(author);
  try {
    const q = new URLSearchParams({ title, ...(sn ? { author: sn } : {}), fields: "title,author_name,cover_i,edition_count", limit: "10" });
    const ol = await getJson("https://openlibrary.org/search.json?" + q);
    const url = pickOpenLibrary(ol.docs, title, author);
    if (url) return { url, source: "openlibrary" };
  } catch (e) { /* try Google next */ }
  try {
    const q = `intitle:${title}${sn ? " inauthor:" + sn : ""}`;
    const g = await getJson("https://www.googleapis.com/books/v1/volumes?" + new URLSearchParams({ q, maxResults: "10", printType: "books" }));
    const url = pickGoogle(g.items, title);
    if (url) return { url, source: "google" };
  } catch (e) { /* no cover */ }
  return null;
}

// Answers /api/search?cover=1&t=Title&a=Author with a redirect to the cover image.
// It lives in the search function because the Hobby plan allows only 12 functions.
export async function coverRedirect(req, res) {
  const t = String(req.query?.t ?? "").trim().slice(0, 120), a = String(req.query?.a ?? "").trim().slice(0, 120);
  if (!t) return res.status(400).json({ error: "missing_title" });
  try {
    const hit = await findCover(t, a);
    if (!hit) {
      res.setHeader("Cache-Control", "public, s-maxage=86400");
      return res.status(404).json({ error: "no_cover" });
    }
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800");
    res.setHeader("Location", hit.url);
    return res.status(302).json({ url: hit.url, source: hit.source });
  } catch (e) {
    return res.status(502).json({ error: "cover_unavailable" });
  }
}
