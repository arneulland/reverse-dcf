// Redirects to a book's cover image, for Shelf Compass: /api/cover?t=Title&a=Author
import { findCover } from "../lib/covers.js";

export default async function handler(req, res) {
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
