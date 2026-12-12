// Cross-checks the numbers the page depends on against a second source.
//
//   price           Yahoo vs Stooq's last close
//   free cash flow  Yahoo vs the SEC filings (operating cash flow minus capex),
//                   for the last three years both cover. US filers only.
//   internal        Yahoo's reported free cash flow vs its own operating cash
//                   flow minus capex. Catches a broken field, not a wrong source.
//
// Where no second source exists the status is "single" and the page says so.

export const TOLERANCE = { price: 0.03, fcf: 0.05, internal: 0.02 };

const rel = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? Math.abs(a - b) / Math.abs(b) : null);

export function crossCheck({ price, stooq, overlap = [], internal = [] }) {
  const items = [];
  if (stooq && stooq.close > 0 && Number.isFinite(price)) {
    const diff = rel(price, stooq.close);
    items.push({ id: "price", kind: "external", source: "Stooq", asOf: stooq.date, a: price, b: stooq.close, diff, ok: diff <= TOLERANCE.price });
  }
  for (const o of overlap.slice(-3)) {
    const diff = rel(o.yahoo, o.edgar);
    if (diff == null) continue;
    items.push({ id: "fcf", kind: "external", source: "SEC EDGAR", year: Number(o.date.slice(0, 4)), a: o.yahoo, b: o.edgar, diff, ok: diff <= TOLERANCE.fcf });
  }
  const inner = internal.slice(-3).map((r) => ({ r, diff: rel(r.reported, r.derived) })).filter((x) => x.diff != null);
  if (inner.length) {
    const worst = inner.reduce((m, x) => (x.diff > m.diff ? x : m));
    items.push({ id: "internal", kind: "internal", source: "Yahoo", year: Number(worst.r.date.slice(0, 4)), a: worst.r.reported, b: worst.r.derived, diff: worst.diff, ok: worst.diff <= TOLERANCE.internal });
  }
  const external = items.filter((i) => i.kind === "external");
  const status = items.some((i) => !i.ok) ? "warn" : external.length ? "ok" : "single";
  return { status, sources: [...new Set(external.map((i) => i.source))], items };
}
