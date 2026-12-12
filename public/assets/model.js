// Valuation model shared by the Reverse DCF page and the front page. Plain functions, no dependencies.
// Tested in test/run.js.
// ---- Valuation model (pure functions; unit-tested in test/run.js) ------------
// Value today = dividends paid along the way + the price in year N, discounted
// at the return you require. Buybacks are not a cash flow here: they show up as
// faster growth per share.
function presentValue(f0, g, r, m, n, payout) {
  let v = 0, f = f0;
  for (let t = 1; t <= n; t++) { f *= 1 + g; v += (payout * f) / Math.pow(1 + r, t); }
  return v + (f * m) / Math.pow(1 + r, n);
}
function bisect(fn, lo, hi) {
  let flo = fn(lo), fhi = fn(hi);
  if (!isFinite(flo) || !isFinite(fhi) || flo * fhi > 0) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2, fm = fn(mid);
    if (flo * fm <= 0) { hi = mid; } else { lo = mid; flo = fm; }
  }
  return (lo + hi) / 2;
}
// Growth in FCF per share that makes the value equal today's price.
function impliedGrowth(price, f0, r, m, n, payout) {
  if (!(price > 0) || !(f0 > 0) || !(m > 0)) return null;
  return bisect((g) => presentValue(f0, g, r, m, n, payout) - price, -0.6, 2);
}
// Annual return if you pay today's price and the scenario plays out.
function scenarioReturn(price, f0, g, m, n, payout) {
  if (!(price > 0) || !(f0 > 0) || !(m > 0)) return null;
  return bisect((r) => presentValue(f0, g, r, m, n, payout) - price, -0.9, 5);
}
// The exit multiple is not a free choice: after the forecast, growth is assumed to fade to
// `gT` a year forever, which is worth (1+gT)/(r-gT) times cash flow. It never exceeds
// today's multiple, so the model does not count on the stock being re-rated upwards.
const TERMINAL_GROWTH = 0.03;
function exitMultiple(r, mult) {
  const steady = (1 + TERMINAL_GROWTH) / Math.max(r - TERMINAL_GROWTH, 0.02);
  return Math.round(mult > 0 ? Math.min(steady, mult) : steady);
}
function futurePrice(f0, g, m, n) { return f0 * Math.pow(1 + g, n) * m; }
function cagr(a, b, years) { return a > 0 && b > 0 && years > 0 ? Math.pow(b / a, 1 / years) - 1 : null; }

// ---- Low-base check ------------------------------------------------------------
// One-off payments (a tax deposit, a legal settlement, an earn-out) can push a single year of
// free cash flow far below normal, and then the price looks like it assumes huge growth.
// `hist` = per-share values for past years (oldest first), `now` = the starting value in use.
// Flags when `now` is more than 35% under the median of the last five positive years.
function lowBase(hist, now) {
  const h = (hist || []).filter((v) => v > 0).slice(-5);
  if (h.length < 4 || !(now > 0)) return null;
  const s = h.slice().sort((a, b) => a - b), n = s.length;
  const med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  return now < med * 0.65 ? { median: med, below: 1 - now / med, years: n } : null;
}

// ---- Snapshot: the short version of the Reverse DCF page ------------------------
// Same defaults the page opens with: 9% required return, 10 years, and the exit multiple
// from exitMultiple() above. Used by the front page and the watchlist.
// Serial acquirers with FCFA2S data use it; everyone else uses free cash flow.
function snapshot(d, o) {
  o = o || {};
  const r = o.r != null ? o.r : 0.09, n = o.n || 10;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  if (!d || !(d.price > 0)) return null;
  const A = d.fcfa2s ? (d.fcfa2s.currency === d.finCurrency ? d.fx : d.fcfa2s.currency === d.currency ? 1 : null) : null;
  let rows, f0 = null, total = null, basis = "fcf", from = null;
  if (A != null) {
    basis = "fcfa2s"; from = d.fcfa2s.comparableFrom || null;
    rows = d.fcfa2s.rows.map((x) => ({ year: x.year, date: x.date, ps: x.fcfa2s / x.shares }));
    const last = d.fcfa2s.rows[d.fcfa2s.rows.length - 1];
    f0 = (last.fcfa2s / last.shares) * A; total = last.fcfa2s;
  } else {
    rows = (d.annual || []).map((x) => ({ year: x.year, date: x.date, ps: x.fcf / x.shares }));
    if (d.ttm && d.ttm.shares > 0) { f0 = (d.ttm.fcf / d.ttm.shares) * d.fx; total = d.ttm.fcf; }
  }
  const crows = rows.filter((x) => !from || x.year >= from);
  let hist = null;
  if (crows.length >= 3) {
    const b = crows[crows.length - 1], a = crows.find((x) => x.ps > 0);
    if (a && a !== b) {
      const yrs = (Date.parse(b.date) - Date.parse(a.date)) / (365.25 * 864e5);
      const c = cagr(a.ps, b.ps, yrs);
      if (c != null && yrs >= 2) hist = { cagr: c, from: a.year, to: b.year };
    }
  }
  const lb = basis === "fcfa2s" ? null : lowBase(rows.map((x) => x.ps), f0 != null ? f0 / d.fx : null);
  const mult = f0 > 0 ? d.price / f0 : null;
  const pay = d.ttm && d.ttm.dividends && total > 0 ? clamp(Math.round((d.ttm.dividends / total) * 100) / 100, 0, 1) : 0;
  const m = exitMultiple(r, mult);
  const g = mult ? impliedGrowth(d.price, f0, r, m, n, pay) : null;
  let verdict = "none";
  if (hist && g != null) { const diff = g - hist.cagr; verdict = Math.abs(diff) < 0.02 ? "same" : diff < 0 ? "less" : "more"; }
  return {
    symbol: d.symbol, name: d.name, currency: d.currency, price: d.price, basis, mult, yield: mult ? 1 / mult : null,
    hist, priced: g, verdict, check: d.check ? d.check.status : null, serial: !!d.serial, lowBase: !!lb,
  };
}
if (typeof module !== "undefined") module.exports = { presentValue, impliedGrowth, scenarioReturn, futurePrice, cagr, snapshot, lowBase, exitMultiple };
