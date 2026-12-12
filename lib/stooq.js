// Second source for the share price: Stooq's free quote feed, no key needed.
// It covers US listings and German ones. Other exchanges (Toronto, Oslo,
// Stockholm and so on) aren't there, and then the page says only Yahoo was used.

export function stooqSymbol(symbol, currency) {
  const s = String(symbol || "").toUpperCase();
  if (!s.includes(".")) return currency === "USD" ? `${s.toLowerCase()}.us` : null;
  if (s.endsWith(".DE") && currency === "EUR") return s.toLowerCase();
  return null;
}

export function parseQuote(csv) {
  const line = String(csv || "").trim().split(/\r?\n/)[1];
  if (!line) return null;
  const [, date, close] = line.split(",");
  const v = Number(close);
  return Number.isFinite(v) && v > 0 ? { date, close: v } : null;
}

export async function lastClose(symbol, currency) {
  const s = stooqSymbol(symbol, currency);
  if (!s) return null;
  try {
    const res = await fetch(`https://stooq.com/q/l/?s=${encodeURIComponent(s)}&f=sd2c&h&e=csv`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    return parseQuote(await res.text());
  } catch {
    return null;
  }
}
