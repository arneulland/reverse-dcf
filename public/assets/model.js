// Valuation model shared by the Reverse DCF page and the front page. Plain functions, no
// dependencies, unit-tested in test/run.js.
//
// The model has one input you choose, the return you require. Everything else is a rule:
//   1. For N years (10 by default) cash flow per share grows at g. The company pays out the
//      share of it that it pays as dividends today. Buybacks are not counted as payout: they
//      show up as faster growth per share, exactly as they do in the track record.
//   2. For the next 10 years growth fades in a straight line to 3%, and the payout rises to
//      100%, because a business that grows slowly no longer needs to keep its cash.
//   3. After that, 3% growth forever with everything paid out, worth (1+3%)/(r-3%) times
//      cash flow.
// There is no exit multiple to guess. The multiple the stock would trade at in year N is an
// output, so you can check it against the multiples it has traded at before.

const TERMINAL_GROWTH = 0.03;
const FADE_YEARS = 10;
const HIGH_YEARS = 10;

function presentValue(f0, g, r, payout, n) {
  if (n == null) n = HIGH_YEARS;
  if (!(r > TERMINAL_GROWTH + 1e-6)) return Infinity;
  let f = f0, v = 0, t = 0;
  for (let i = 1; i <= n; i++) { t++; f *= 1 + g; v += (payout * f) / Math.pow(1 + r, t); }
  for (let i = 1; i <= FADE_YEARS; i++) {
    t++;
    const gi = g + ((TERMINAL_GROWTH - g) * i) / FADE_YEARS;
    const pi = payout + ((1 - payout) * i) / FADE_YEARS;
    f *= 1 + gi;
    v += (pi * f) / Math.pow(1 + r, t);
  }
  return v + (f * (1 + TERMINAL_GROWTH)) / (r - TERMINAL_GROWTH) / Math.pow(1 + r, t);
}
function bisect(fn, lo, hi) {
  let flo = fn(lo);
  const fhi = fn(hi);
  if (!isFinite(flo) || !isFinite(fhi) || flo * fhi > 0) return null;
  for (let i = 0; i < 90; i++) {
    const mid = (lo + hi) / 2, fm = fn(mid);
    if (flo * fm <= 0) hi = mid; else { lo = mid; flo = fm; }
  }
  return (lo + hi) / 2;
}
// Growth per share for the first N years that makes the value equal today's price.
function impliedGrowth(price, f0, r, payout, n) {
  if (!(price > 0) || !(f0 > 0)) return null;
  return bisect((g) => presentValue(f0, g, r, payout, n) - price, -0.5, 1.5);
}
// Yearly return from today's price if growth for the first N years turns out to be g.
function returnIf(price, f0, g, payout, n) {
  if (!(price > 0) || !(f0 > 0) || g == null) return null;
  return bisect((r) => presentValue(f0, g, r, payout, n) - price, TERMINAL_GROWTH + 0.0005, 1.5);
}
// What the share would be worth in year N, and that as a multiple of cash flow then.
function priceAt(f0, g, r, payout, n) {
  if (n == null) n = HIGH_YEARS;
  const fN = f0 * Math.pow(1 + g, n);
  return presentValue(fN, g, r, payout, 0);
}
function multipleAt(g, r, payout) { return presentValue(1, g, r, payout, 0); }
// How many years of growth at g the price pays for before the fade starts.
function yearsPriced(price, f0, g, r, payout) {
  if (!(price > 0) || !(f0 > 0) || g == null || g <= TERMINAL_GROWTH + 0.005) return null;
  let prev = presentValue(f0, g, r, payout, 0);
  if (prev >= price) return { years: 0, more: false };
  for (let n = 1; n <= 30; n++) {
    const v = presentValue(f0, g, r, payout, n);
    if (v >= price) return { years: n - 1 + (price - prev) / (v - prev), more: false };
    prev = v;
  }
  return { years: 30, more: true };
}
function cagr(a, b, years) { return a > 0 && b > 0 && years > 0 ? Math.pow(b / a, 1 / years) - 1 : null; }

// ---- History -------------------------------------------------------------------
// Growth is the slope of a straight line through the logarithms of every year, not the
// change from the first year to the last. One odd year at either end then moves the answer
// a little instead of a lot.
const YEAR = 365.25 * 864e5;
function trendGrowth(pts) {
  const q = pts.filter((p) => p.v > 0 && isFinite(p.v));
  if (q.length < 3) return null;
  const n = q.length;
  const mx = q.reduce((s, p) => s + p.t, 0) / n;
  const my = q.reduce((s, p) => s + Math.log(p.v), 0) / n;
  let sxy = 0, sxx = 0;
  for (const p of q) { sxy += (p.t - mx) * (Math.log(p.v) - my); sxx += (p.t - mx) * (p.t - mx); }
  return sxx > 0 ? Math.exp(sxy / sxx) - 1 : null;
}
// rows: [{ date, year, ps, total, shares, sharesEst }] oldest first.
// Uses the last 10 years at most. Needs four positive years spanning three years or more,
// and a positive latest year.
function historyStats(rows, from) {
  let r = (rows || []).filter((x) => !from || x.year >= from).slice(-11);
  if (r.length < 4 || !(r[r.length - 1].ps > 0)) return null;
  const t = (x) => Date.parse(x.date) / YEAR;
  const pos = r.filter((x) => x.ps > 0);
  if (pos.length < 4 || t(pos[pos.length - 1]) - t(pos[0]) < 2.9) return null;
  const g = trendGrowth(pos.map((x) => ({ t: t(x), v: x.ps })));
  if (g == null) return null;
  const out = { cagr: g, from: pos[0].year, to: pos[pos.length - 1].year, years: pos.length, skipped: r.length - pos.length };
  // Last five years, when there are at least eight, so a change of pace shows.
  if (r.length >= 8) {
    const last = r.slice(-6).filter((x) => x.ps > 0);
    const gr = last.length >= 4 ? trendGrowth(last.map((x) => ({ t: t(x), v: x.ps }))) : null;
    if (gr != null) out.recent = { cagr: gr, from: last[0].year };
  }
  // The verdict compares with the slower of the two paces, so it never flatters.
  out.pace = out.recent ? Math.min(out.cagr, out.recent.cagr) : out.cagr;
  out.paceIs = out.recent && out.recent.cagr < out.cagr ? "recent" : "long";
  // Per-share growth = the business growing + the share count shrinking (or growing).
  const tot = trendGrowth(pos.map((x) => ({ t: t(x), v: x.total })));
  const real = pos.filter((x) => !x.sharesEst && x.shares > 0);
  const sh = real.length >= 3 ? trendGrowth(real.map((x) => ({ t: t(x), v: x.shares }))) : null;
  if (tot != null) out.business = tot;
  if (sh != null) { out.shares = sh; out.sharesFrom = real[0].year; }
  out.sharesEst = pos.some((x) => x.sharesEst);
  return out;
}

// ---- Is the starting point normal? ------------------------------------------------
// One-off payments (a tax deposit, a legal settlement, an earn-out) can push one year far
// below normal: then the price looks like it assumes huge growth. A cyclical business at
// the top of its cycle does the opposite and looks cheap. Both are checked against the
// median of the last five years. `trend` allows for normal growth before calling it a peak.
function median(a) {
  const s = a.slice().sort((x, y) => x - y), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
function baseCheck(hist, now, trend) {
  const h = (hist || []).filter((v) => v > 0).slice(-5);
  if (h.length < 4 || !(now > 0)) return null;
  const med = median(h);
  if (now < med * 0.65) return { kind: "low", median: med, off: 1 - now / med, years: h.length };
  const allow = Math.max(1.6, Math.pow(1 + Math.max(trend || 0, 0), 3) * 1.15);
  if (now > med * allow) return { kind: "high", median: med, off: now / med - 1, years: h.length };
  return null;
}
// Kept for the front page's older callers.
function lowBase(hist, now) { const c = baseCheck(hist, now); return c && c.kind === "low" ? { median: c.median, below: c.off, years: c.years } : null; }

// ---- Turning a company payload into per-share series ---------------------------------
function acqFx(d) {
  const a = d && d.fcfa2s;
  if (!a) return null;
  return a.currency === d.finCurrency ? d.fx : a.currency === d.currency ? 1 : null;
}
function monthlyAt(d, ds) {
  let v = null;
  for (const p of d.monthly || []) { if (p[0] <= ds) v = p; else break; }
  return v;
}
function acqRows(d) {
  if (!d || !d.fcfa2s || acqFx(d) == null) return null;
  const same = d.fcfa2s.currency === d.currency;
  return d.fcfa2s.rows.map((r) => { const m = monthlyAt(d, r.date); return { ...r, price: m ? m[1] : null, fx: same ? 1 : (m && m[2]) || d.fx }; });
}
function bases(d) {
  const out = ["fcf"];
  if (!d) return out;
  if ((d.annual || []).some((r) => r.eps != null) || (d.ttm && d.ttm.eps != null)) out.push("eps");
  if (acqRows(d)) out.push("fcfa2s");
  return out;
}
// Which measure a company opens on: the company's own FCFA2S for serial acquirers where we
// have it, earnings for banks and insurers (their cash flow mixes in customers' money),
// otherwise free cash flow.
function defaultBasis(d) {
  const b = bases(d);
  if (b.includes("fcfa2s")) return "fcfa2s";
  if (d && d.financial && b.includes("eps")) return "eps";
  return "fcf";
}
// Stock-based pay is a real cost to owners, so it is deducted when the data has it.
function sbcDefault(d, basis) { return basis === "fcf" && !!(d && d.ttm && d.ttm.sbc > 0); }
function perShare(row, basis, sbc) {
  if (basis === "eps") return row.eps != null ? row.eps : null;
  if (basis === "fcfa2s") return row.fcfa2s != null && row.shares ? row.fcfa2s / row.shares : null;
  if (!(row.shares > 0) || row.fcf == null) return null;
  return (row.fcf - (sbc && row.sbc ? row.sbc : 0)) / row.shares;
}
function payoutShare(d, basis, sbc) {
  const t0 = d && d.ttm;
  if (!t0 || !t0.dividends) return 0;
  let total = null;
  if (basis === "fcf") total = t0.fcf - (sbc && t0.sbc ? t0.sbc : 0);
  else if (basis === "eps") total = t0.eps != null ? t0.eps * t0.shares : null;
  else { const r = acqRows(d); total = r && r.length ? r[r.length - 1].fcfa2s : null; }
  return total > 0 ? Math.min(1, Math.max(0, Math.round((t0.dividends / total) * 100) / 100)) : 0;
}
// Everything the page and the front page need about the company's history for one measure.
function series(d, basis, sbc) {
  const out = { rows: [], hist: null, range: null, ttmPs: null, payout: 0 };
  if (!d) return out;
  const acq = basis === "fcfa2s" ? acqRows(d) : null;
  out.rows = (acq || d.annual || [])
    .map((r) => {
      const ps = perShare(r, basis, sbc);
      const total = basis === "fcfa2s" ? r.fcfa2s : ps != null && r.shares ? ps * r.shares : null;
      return { ...r, ps, total };
    })
    .filter((r) => r.ps != null && isFinite(r.ps))
    .map((r) => ({ ...r, mult: r.ps > 0 && r.price ? r.price / (r.ps * r.fx) : null }));
  const last = out.rows[out.rows.length - 1];
  if (acq) out.ttmPs = last ? last.ps * acqFx(d) : null;
  else {
    const v = d.ttm ? perShare(d.ttm, basis, sbc) : null;
    out.ttmPs = v != null && isFinite(v) ? v * d.fx : basis === "eps" && last ? last.ps * d.fx : null;
  }
  out.hist = historyStats(out.rows, acq ? d.fcfa2s.comparableFrom : null);
  out.payout = payoutShare(d, basis, sbc);
  // The multiples the stock has traded at, month by month, against the latest fiscal year.
  const all = out.rows, ms = [];
  let i = 0;
  for (const [ds, close, fx] of d.monthly || []) {
    while (i + 1 < all.length && all[i + 1].date <= ds) i++;
    if (!all[i] || all[i].date > ds || !(all[i].ps > 0)) continue;
    const m = close / (all[i].ps * fx);
    if (m > 0 && m <= 150) ms.push(m);
  }
  if (ms.length && all.length) out.range = { lo: Math.min(...ms), hi: Math.max(...ms), mid: median(ms), from: all[0].year };
  return out;
}

// ---- Verdict ---------------------------------------------------------------------
// If the company keeps growing at its past pace, what do you earn at today's price?
// Within a point of what you require counts as fair.
function verdictFor(ret, r) {
  if (ret == null) return "none";
  return ret > r + 0.01 ? "less" : ret < r - 0.01 ? "more" : "same";
}

// ---- Snapshot: the short version of the Reverse DCF page ------------------------
// Same defaults the page opens with. Used by the front page and the watchlist.
function snapshot(d, o) {
  o = o || {};
  const r = o.r != null ? o.r : 0.09, n = o.n || HIGH_YEARS;
  if (!d || !(d.price > 0)) return null;
  const basis = defaultBasis(d), sbc = sbcDefault(d, basis);
  const s = series(d, basis, sbc);
  const f0 = s.ttmPs, pay = s.payout;
  const mult = f0 > 0 ? d.price / f0 : null;
  const g = mult ? impliedGrowth(d.price, f0, r, pay, n) : null;
  const hist = s.hist;
  const ret = hist && mult ? returnIf(d.price, f0, hist.pace, pay, n) : null;
  const check = baseCheck(s.rows.map((x) => x.ps * x.fx), f0, hist && hist.cagr);
  return {
    symbol: d.symbol, name: d.name, currency: d.currency, price: d.price, basis, mult, yield: mult ? 1 / mult : null,
    hist, priced: g, ret, verdict: hist && g != null ? verdictFor(ret, r) : "none",
    check: d.check ? d.check.status : null, serial: !!d.serial, base: check ? check.kind : null, lowBase: !!(check && check.kind === "low"),
  };
}

if (typeof module !== "undefined") module.exports = {
  TERMINAL_GROWTH, FADE_YEARS, HIGH_YEARS,
  presentValue, impliedGrowth, returnIf, priceAt, multipleAt, yearsPriced, cagr,
  trendGrowth, historyStats, baseCheck, lowBase, median,
  acqFx, acqRows, bases, defaultBasis, sbcDefault, perShare, payoutShare, series, verdictFor, snapshot,
};
