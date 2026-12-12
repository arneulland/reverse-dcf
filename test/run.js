import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { mockFetch } from "./fixtures.js";

globalThis.fetch = mockFetch;
const { search, chart, fundamentals } = await import("../lib/yahoo.js");
const { history } = await import("../lib/edgar.js");
const { buildCompany } = await import("../lib/build.js");

// --- the model, taken straight from the page --------------------------------
const src = readFileSync(new URL("../public/assets/model.js", import.meta.url), "utf8");
const mod = { exports: {} };
vm.runInNewContext(src, { module: mod, Math, isFinite });
const M = mod.exports;
const { presentValue, impliedGrowth, returnIf, priceAt, multipleAt, yearsPriced, trendGrowth, historyStats, baseCheck } = M;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, want ${b}`);

// With 3% growth from day one and everything paid out, the model is a plain perpetuity.
near(presentValue(1, 0.03, 0.09, 1, 10), 1.03 / 0.06, 1e-9, "3% forever, all paid out = (1+g)/(r-g)");
near(multipleAt(0.03, 0.09, 1), 1.03 / 0.06, 1e-9, "multiple then is the steady-state multiple");
// Round trips: the implied growth earns exactly the required return, with and without payout.
for (const pay of [0, 0.23, 0.8]) {
  const g = impliedGrowth(429.56, 11.7, 0.09, pay, 10);
  near(returnIf(429.56, 11.7, g, pay, 10), 0.09, 1e-6, "round trip, payout " + pay);
  near(priceAt(11.7, g, 0.09, pay, 10) / (11.7 * Math.pow(1 + g, 10)), multipleAt(g, 0.09, pay), 1e-9, "price then = multiple x cash flow then");
}
// Higher required return needs more growth; more years at high growth need less.
assert.ok(impliedGrowth(100, 4, 0.10, 0.3) > impliedGrowth(100, 4, 0.08, 0.3), "higher return needs more growth");
assert.ok(impliedGrowth(100, 4, 0.09, 0.3, 15) < impliedGrowth(100, 4, 0.09, 0.3, 5), "a longer runway needs less growth a year");
assert.equal(impliedGrowth(100, -2, 0.1, 0), null, "negative cash flow has no answer");
// Years priced: growing at exactly the implied rate for 10 years is what the price pays for.
{
  const g = impliedGrowth(400, 10, 0.09, 0.2, 10);
  near(yearsPriced(400, 10, g, 0.09, 0.2).years, 10, 0.05, "years priced at the implied growth = 10");
  assert.equal(yearsPriced(400, 10, 0.02, 0.09, 0.2), null, "no answer when growth is below the fade rate");
}
// Trend growth ignores the order of noise and recovers a clean rate.
near(trendGrowth([0, 1, 2, 3, 4].map((t) => ({ t, v: 5 * Math.pow(1.12, t) }))), 0.12, 1e-9, "trend of a clean 12% series");
{
  // Visa-like: two weak early years pull a first-to-last rate around far more than the trend.
  const v = [2.54, 2.11, 3.63, 5.29, 5.33, 4.38, 6.64, 8.37, 9.45, 9.21, 10.97, 11.43];
  const rows = v.map((ps, i) => ({ year: 2015 + i, date: `${2015 + i}-09-30`, ps, total: ps * 2, shares: 2 }));
  const h = historyStats(rows);
  assert.equal(h.from, 2016, "uses the last ten years");
  near(h.cagr, 0.160, 0.005, "Visa-like ten-year trend");
  near(h.recent.cagr, 0.106, 0.005, "last five years");
  assert.equal(h.pace, h.recent.cagr, "the verdict uses the slower pace");
  near(h.shares, 0, 1e-9, "flat share count");
}
assert.equal(historyStats([{ year: 2024, date: "2024-12-31", ps: 1 }, { year: 2025, date: "2025-12-31", ps: 2 }]), null, "too few years");
// Starting point checks.
assert.equal(baseCheck([2.59, 2.19, 2.25, 1.10, 1.23], 1.23).kind, "low", "Coca-Cola 2025: one-off payments");
assert.equal(baseCheck([1, 1.2, 0.8, 1, 1.1], 3).kind, "high", "a cyclical at the top");
assert.equal(baseCheck([41.7, 40.3, 54.7, 69.5, 79.4], 79.4, 0.16), null, "a fast grower is not a peak");
assert.equal(baseCheck([2.59, 2.19, 2.25, 2.4, 2.3], 2.2), null, "a normal year is not flagged");

// --- data assembly ----------------------------------------------------------
const hits = await search("constellation");
assert.deepEqual(hits.map((h) => h.symbol), ["CSU.TO", "CNSWF", "STZ"], "search keeps equities only");

async function company(symbol, withEdgar) {
  const [c, fund, edgarRows] = await Promise.all([chart(symbol), fundamentals(symbol), withEdgar ? history(symbol) : []]);
  const fin = fund.annualFreeCashFlow.at(-1).currency;
  const fxChart = fin !== c.meta.currency ? await chart(`${fin}${c.meta.currency}=X`) : null;
  const { lastClose } = await import("../lib/stooq.js");
  const stooq = await lastClose(symbol, c.meta.currency);
  return buildCompany({ symbol, chart: c, fund, edgarRows, fxChart, stooq });
}
const csu = await company("CSU.TO", false);
assert.equal(csu.currency, "CAD"); assert.equal(csu.finCurrency, "USD");
near(csu.fx, 1.418, 1e-9, "fx");
near((csu.ttm.fcf / csu.ttm.shares) * csu.fx, 130.1, 0.2, "CSU FCF per share in CAD");
assert.equal(csu.annual.length, 4);
assert.ok(csu.annual.every((r) => r.price > 0 && r.fx > 1.1), "year-end price and fx present");
assert.equal(csu.ttm.dividends, 8.5e7, "dividends are positive");

// Visa-style filer: SEC years have cash flow but no share count (tagged per share class).
{
  const [c, fund] = await Promise.all([chart("SPLT"), fundamentals("SPLT")]);
  const real = await history("SPLT");
  const old = real.filter((r) => r.date < fund.annualFreeCashFlow[0].date.slice(0, 4) + "-01-01");
  const noShares = real.map((r) => ({ ...r, shares: null }));
  if (noShares.length) {
    const b = buildCompany({ symbol: "SPLT", chart: c, fund, edgarRows: noShares });
    assert.ok(b.annual.length >= fund.annualFreeCashFlow.length, "rows without share counts do not drop Yahoo years");
    if (b.annual.length > fund.annualFreeCashFlow.length) {
      assert.ok(b.warnings.includes("shares_estimated") && b.sharePace, "estimated share counts are flagged");
      const est = b.annual.filter((r) => r.sharesEst), known = b.annual.filter((r) => !r.sharesEst);
      assert.ok(est.length && est.every((r) => r.shares > 0), "estimated years get a share count");
      // rolled back at the known pace: the oldest estimate sits on the known trend
      const pace = b.sharePace.pace;
      const yrs = (Date.parse(known[0].date) - Date.parse(est[0].date)) / (365.25 * 864e5);
      near(est[0].shares, known[0].shares / Math.pow(1 + pace, yrs), 1, "share estimate follows the known pace");
    }
  }
  {
    const { isFinancial } = await import("../lib/build.js");
    assert.equal(isFinancial({ industry: "Banks - Diversified" }), true);
    assert.equal(isFinancial({ industry: "Insurance - Life" }), true);
    assert.equal(isFinancial({ industry: "Credit Services" }), false, "Visa and Mastercard are not banks");
    assert.equal(isFinancial(null), false);
  }
}
const sp = await company("SPLT", true);
assert.deepEqual(sp.sources, ["yahoo", "edgar"]);
assert.equal(sp.annual[0].year, 2014); assert.equal(sp.annual.length, 12);
const ratios = sp.annual.slice(1).map((r, i) => r.shares / sp.annual[i].shares);
assert.ok(ratios.every((x) => x > 0.9 && x < 1.1), "share count is continuous across the split: " + ratios.map((x) => x.toFixed(2)));
assert.equal(sp.annual.find((r) => r.year === 2023).src, "yahoo", "Yahoo wins where both have the year");
near(sp.ttm.shares, 3.97e9, 1, "latest share count");

// a hole in the SEC history drops everything older than the hole
const { adjustForSplits } = await import("../lib/build.js");
const c0 = await chart("SPLT"), f0 = await fundamentals("SPLT");
const holed = (await history("SPLT")).filter((r) => !["2017", "2018"].includes(r.date.slice(0, 4)));
const gap = buildCompany({ symbol: "SPLT", chart: c0, fund: f0, edgarRows: holed });
assert.equal(gap.annual[0].year, 2019, "history starts after the gap");

console.log("All checks passed.");

console.log("Payout checks passed.");

// --- attention score ---------------------------------------------------------
{
  const A = await import("../lib/attention.js");
  assert.equal(A.cleanName("Constellation Software Inc."), "Constellation Software");
  assert.equal(A.cleanName("Microsoft Corporation"), "Microsoft");
  assert.equal(A.cleanName("Kongsberg Gruppen ASA"), "Kongsberg Gruppen");
  assert.equal(A.cleanName("Atlas Copco AB Class A"), "Atlas Copco");
  assert.equal(A.usSymbol("BRK-B"), "BRK.B");
  assert.equal(A.usSymbol("MSFT"), "MSFT");
  assert.equal(A.usSymbol("CSU.TO"), null);
  assert.equal(A.usSymbol("KOG.OL"), null);
  assert.equal(A.logPoints(10, [10, 20000]), 0);
  assert.equal(A.logPoints(20000, [10, 20000]), 100);
  near(A.logPoints(Math.sqrt(10 * 20000), [10, 20000]), 50, 1e-9, "log midpoint");
  assert.equal(A.logPoints(0, [1, 100]), 0);
  assert.equal(A.logPoints(1e9, [1, 100]), 100);

  // only the sources that answered count, re-weighted
  const only = A.scoreAll({ wiki: { avg30: 20000, ratio: 1 }, news: { week: 1, quarter: 13 } });
  assert.equal(only.score, 50, "wiki 100 + news 0 at equal weight");
  assert.equal(A.scoreAll({}).score, null, "no sources, no score");
  assert.equal(A.scoreAll({ news: { week: 0, quarter: 0 } }).score, 1, "floor is 1");

  // trend: capped news and thin Reddit counts are left out
  assert.deepEqual(A.trend({ news: { week: 100, quarter: 100 } }), null);
  assert.deepEqual(A.trend({ reddit: { mentions: 3, prev: 1 } }), null);
  assert.equal(A.trend({ wiki: { ratio: 1.5 } }).label, "Rising");
  assert.equal(A.trend({ wiki: { ratio: 0.7 } }).label, "Falling");
  const tr = A.trend({ wiki: { ratio: 2 }, reddit: { mentions: 50, prev: 100 } });
  near(tr.ratio, 1, 1e-9, "geometric mean of 2 and 0.5");

  const msft = await A.attention("MSFT", "Microsoft Corporation");
  assert.equal(msft.sources.wiki.status, "ok");
  assert.equal(msft.sources.reddit.data.mentions, 240);
  assert.equal(msft.sources.stocktwits.data.watchers, 520000);
  assert.ok(msft.score >= 60 && msft.score <= 100, "MSFT scores high: " + msft.score);
  assert.equal(msft.trend.label, "Rising", "wiki 1.4x and Reddit 1.5x");

  const csuA = await A.attention("CSU.TO", "Constellation Software Inc.");
  assert.equal(csuA.sources.reddit.status, "not_applicable");
  assert.equal(csuA.sources.stocktwits.status, "not_applicable");
  assert.ok(csuA.score > 0 && csuA.score < msft.score, "CSU below MSFT: " + csuA.score);

  const none = await A.attention("ZZZZ", "Nothing Known");
  assert.equal(none.sources.wiki.status, "no_data");
  assert.equal(none.sources.stocktwits.status, "unavailable");
  console.log("Attention checks passed. MSFT", msft.score, msft.trend.label, "| CSU.TO", csuA.score, csuA.trend?.label);
}

// --- compounding -------------------------------------------------------------
{
  const html2 = readFileSync(new URL("../public/compounding/index.html", import.meta.url), "utf8");
  const m2 = { exports: {} };
  vm.runInNewContext(html2.match(/<script id="model">([\s\S]*?)<\/script>/)[1], { module: m2, Math });
  const { project, crossover, doublingYears } = m2.exports;
  // Same inputs as the original spreadsheet: 1,436,639 start, 12%, 35,000 a year.
  const rows = project(1436639, 0.12, 35000, 30, {});
  assert.equal(rows[0].bal, 1436639);
  near(rows[1].bal, 1436639 * 1.12 + 35000, 1e-6, "year 1 balance");
  near(rows[1].earned, 1436639 * 0.12, 1e-6, "year 1 growth");
  near(rows[2].bal, rows[1].bal * 1.12 + 35000, 1e-6, "year 2 balance");
  near(rows[30].put, 1436639 + 30 * 35000, 1e-6, "contributions");
  // closed form: S(1+r)^n + A((1+r)^n - 1)/r
  near(rows[30].bal, 1436639 * Math.pow(1.12, 30) + 35000 * (Math.pow(1.12, 30) - 1) / 0.12, 1e-3, "closed form");
  // extras behave like the sheet's extra column
  const x = project(1000, 0.1, 100, 3, { 0: 500, 2: -200 });
  assert.equal(x[0].bal, 1500); near(x[1].bal, 1750, 1e-9, "x1"); near(x[2].bal, 1825, 1e-9, "x2"); near(x[3].bal, 2107.5, 1e-9, "x3");
  near(x[3].base, 1000 * 1.331 + 100 * 3.31, 1e-9, "balance without extras");
  assert.equal(crossover(project(10000, 0.08, 6000, 30, {}), 6000), 9, "growth beats contributions in year 9");
  near(doublingYears(0.072), 9.97, 0.01, "doubling at 7.2%");
  console.log("Compounding checks passed.");
}

// --- member access -----------------------------------------------------------
{
  const A = await import("../lib/access.js");
  const S = "test-secret", now = Date.UTC(2026, 10, 24, 12);
  const code = await A.personalCode(S, "Arne@Example.com ", "2710");
  assert.match(code, /^TC-2710-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(A.normCode(code.toLowerCase().replace(/-/g, " ")), code, "codes forgive case and spaces");
  const ok = await A.checkCode(S, "arne@example.com", code, now);
  assert.equal(ok.kind, "member"); assert.equal(ok.exp, Date.UTC(2027, 10, 1), "valid through Oct 2027");
  assert.equal((await A.checkCode(S, "someone@else.com", code, now)).error, "bad_code", "code is tied to the email");
  assert.equal((await A.checkCode("other", "arne@example.com", code, now)).error, "bad_code", "other secret");
  assert.equal((await A.checkCode(S, "arne@example.com", code, Date.UTC(2027, 10, 1))).error, "expired");
  assert.equal((await A.checkCode(S, "arne@example.com", code.slice(0, -1) + (code.endsWith("A") ? "B" : "A"), now)).error, "bad_code");
  assert.equal((await A.checkCode(undefined, "a@b.co", code, now)).error, "not_configured");

  const m = await A.monthlyCode(S, "2611");
  assert.equal((await A.checkCode(S, "", m, now)).kind, "monthly", "monthly needs no email");
  assert.equal((await A.checkCode(S, "", m, Date.UTC(2026, 11, 7, 23))).kind, "monthly", "grace week");
  assert.equal((await A.checkCode(S, "", m, Date.UTC(2026, 11, 8, 1))).error, "expired");
  assert.equal((await A.checkCode(S, "", await A.monthlyCode(S, "2612"), now)).error, "bad_code", "next month's code isn't live yet");

  const s = await A.makeSession(S, ok, now);
  assert.equal(s.maxAge, 180 * 86400, "session capped at 180 days");
  const r = await A.readSession(S, s.value, now);
  assert.equal(r.email, "arne@example.com");
  assert.equal(await A.readSession(S, s.value, now, ["arne@example.com"]), null, "revoked");
  assert.equal(await A.readSession(S, s.value.replace(/^./, "x"), now), null, "tampered");
  assert.equal(await A.readSession(S, s.value, now + 181 * 864e5), null, "expired session");
  const sm = await A.makeSession(S, { kind: "monthly", email: null, exp: Date.UTC(2026, 11, 8) }, now);
  assert.equal(sm.maxAge, Math.floor((Date.UTC(2026, 11, 8) - now) / 1000), "monthly session ends with the grace week");

  assert.ok(A.isGated("/attention") && A.isGated("/attention/") && A.isGated("/compounding/index.html") && A.isGated("/api/attention"));
  assert.ok(A.isGated("/reverse-dcf") && A.isGated("/api/company") && A.isGated("/api/search"));
  assert.ok(!A.isGated("/") && !A.isGated("/api/health") && !A.isGated("/api/me") && !A.isGated("/join") && !A.isGated("/attentionx"));

  const env = { ACCESS_SECRET: S };
  const req = (p, cookie = "") => new Request("https://x.test" + p, { headers: { cookie } });
  const g1 = await A.gate(req("/attention?t=MSFT"), env);
  assert.equal(g1.status, 302); assert.equal(g1.headers.get("location"), "/join?next=%2Fattention%3Ft%3DMSFT");
  assert.equal((await A.gate(req("/api/attention?symbol=MSFT"), env)).status, 401);
  assert.equal(await A.gate(req("/"), env), null, "hub stays open");
  const live = await A.makeSession(S, ok);
  assert.equal(await A.gate(req("/attention", "a=1; tc_member=" + encodeURIComponent(live.value)), env), null, "member passes");
  assert.equal((await A.gate(req("/attention"), {})).status, 302, "fails closed without a secret");
  console.log("Access checks passed.");
}

// --- admin -------------------------------------------------------------------
{
  const A = await import("../lib/access.js");
  const S = "test-secret", env = { ACCESS_SECRET: S, ADMIN_EMAIL: "boss@example.com" };
  const req = (p, v) => new Request("https://x.test" + p, { headers: { cookie: v ? "tc_member=" + encodeURIComponent(v) : "" } });
  const member = (await A.makeSession(S, { kind: "member", email: "boss@example.com", exp: Date.now() + 864e5 })).value;
  const adminOther = (await A.makeSession(S, { kind: "admin", email: "other@example.com", exp: Date.now() + 864e5 })).value;
  const admin = (await A.makeSession(S, { kind: "admin", email: "boss@example.com", exp: Date.now() + 864e5 })).value;
  assert.ok(A.isAdminPath("/admin") && A.isAdminPath("/admin/") && A.isAdminPath("/api/admin") && !A.isAdminPath("/administrator"));
  assert.equal((await A.gate(req("/admin"), env)).headers.get("location"), "/join?next=%2Fadmin", "no session");
  assert.equal((await A.gate(req("/admin", member), env)).status, 302, "a member code isn't enough, even with the admin email");
  assert.equal((await A.gate(req("/admin", adminOther), env)).status, 302, "admin session for another email");
  assert.equal((await A.gate(req("/api/admin", member), env)).status, 401);
  assert.equal(await A.gate(req("/admin", admin), env), null, "admin passes");
  assert.equal(await A.gate(req("/attention", admin), env), null, "admin can use the tools");
  assert.equal((await A.gate(req("/admin", admin), { ACCESS_SECRET: S })).status, 302, "no ADMIN_EMAIL set, no admin");
  console.log("Admin checks passed.");
}

// --- diversification simulator ----------------------------------------------
{
  const html3 = readFileSync(new URL("../public/diversification/index.html", import.meta.url), "utf8");
  const m3 = { exports: {} };
  vm.runInNewContext(html3.match(/<script id="model">([\s\S]*?)<\/script>/)[1], { module: m3, Math, Float64Array, Array });
  const { weights, simulate, quantile, share, requiredEdge } = m3.exports;
  const sum = (w) => w.reduce((a, b) => a + b, 0);
  near(sum(weights(15, "conviction")), 1, 1e-12, "weights sum to 1");
  near(weights(15, "conviction")[0], 2 / 18, 1e-12, "top 3 double weight");
  near(weights(10, "bigbet")[0], 0.25, 1e-12, "big bet 25%");
  near(weights(1, "bigbet")[0], 1, 1e-12, "one stock");
  const base = { scheme: "equal", alpha: 0, idio: 0.32, mu: 0.08, years: 10, rebalance: false, paths: 3000, seed: 3 };
  const t0 = Date.now();
  const one = simulate({ ...base, n: 1 }), many = simulate({ ...base, n: 50 });
  const spread = (r) => quantile(r.rel, 0.9) - quantile(r.rel, 0.1);
  assert.ok(spread(one) > 3 * spread(many), "one stock spreads far wider than fifty");
  // skew: a single random stock usually lags the index (Bessembinder)
  assert.ok(share(one.rel, (x) => x > 0) < 0.42, "single stock beats index well under half the time: " + share(one.rel, (x) => x > 0));
  // mean wealth is preserved: average of growth factors ~ index average
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const mw = (r) => avg(Array.from(r.port, (c) => Math.pow(1 + c, 10))), iw = (r) => avg(Array.from(r.idx, (c) => Math.pow(1 + c, 10)));
  near(mw(many) / iw(many), 1, 0.03, "no edge: expected wealth equals the index");
  const edge = simulate({ ...base, n: 10, alpha: 0.04 });
  assert.ok(share(edge.rel, (x) => x > 0) > 0.7, "a 4% edge with 10 stocks usually wins");
  const need = requiredEdge({ ...base, n: 10 }, 2 / 3);
  assert.ok(need > 0.005 && need < 0.06, "required edge for 10 stocks is a few percent: " + need);
  console.log("Diversification checks passed. Edge needed for 10 stocks:", (need * 100).toFixed(1) + "%", "in", Date.now() - t0, "ms");
}

// --- would you have held -------------------------------------------------------
{
  const html4 = readFileSync(new URL("../public/held/index.html", import.meta.url), "utf8");
  const m4 = { exports: {} };
  vm.runInNewContext(html4.match(/<script id="model">([\s\S]*?)<\/script>/)[1], { module: m4, Math });
  const { underwater, falls, panic } = m4.exports;
  const P = [100, 120, 60, 50, 90, 130, 110, 140, 70, 75].map((p, i) => [`20${10 + i}-01-01`, p]);
  const F = falls(P, 0.3);
  assert.equal(F.length, 2, "two falls over 30%");
  near(F[0].depth, 50 / 120 - 1, 1e-12, "first fall from 120 to 50");
  assert.equal(F[0].peakI, 1); assert.equal(F[0].troughI, 3); assert.equal(F[0].recoverI, 5);
  near(F[1].depth, 70 / 140 - 1, 1e-12, "second fall, not yet recovered");
  assert.equal(F[1].recoverI, null);
  assert.equal(falls(P, 0.6).length, 0, "nothing over 60%");
  near(underwater(P)[3], 50 / 120 - 1, 1e-12, "underwater at the bottom");
  // sell at -40%: sells at 60 (from 120), buys back above 120 at 130, sells again at 70 (from 140)
  const s = panic(P, 0.4, "high");
  assert.equal(s.sells, 2); assert.equal(s.out, true);
  near(s.value, 10000 / 100 * 60 / 130 * 70, 1e-9, "panic path value");
  near(panic(P, 0.4, "never").value, 6000, 1e-9, "sold once, never back");
  console.log("Held checks passed.");
}

// --- moat test -------------------------------------------------------------------
{
  const html5 = readFileSync(new URL("../public/moat/index.html", import.meta.url), "utf8");
  const m5 = { exports: {} };
  vm.runInNewContext(html5.match(/<script id="model">([\s\S]*?)<\/script>/)[1], { module: m5, Object });
  const { classify } = m5.exports;
  const pw = { switching: { on: true, benefit: "b", barrier: "c" } };
  assert.equal(classify({}).verdict, null);
  assert.equal(classify({ proof: "no", change: "no" }).verdict, "none", "no record, no change");
  assert.equal(classify({ proof: "yes", powers: {} }).verdict, null, "needs a power");
  assert.equal(classify({ proof: "yes", powers: pw, dur: "wide" }).verdict, "wide");
  assert.equal(classify({ proof: "yes", powers: pw, dur: "wide", gov: "yes" }).verdict, "narrow", "regulator caps at narrow");
  assert.equal(classify({ proof: "yes", powers: pw, dur: "narrow" }).verdict, "narrow");
  assert.equal(classify({ proof: "no", change: "yes", powers: pw, dur: "wide" }).verdict, "narrow", "no record can't be wide");
  console.log("Moat checks passed.");
}

// --- moat data -------------------------------------------------------------------
{
  const { roicRows } = await import("../lib/moat.js");
  const s = (vals) => vals.map(([d, v]) => ({ date: d, value: v }));
  const rows = roicRows({
    annualEBIT: s([["2024-12-31", 100], ["2025-12-31", 120]]),
    annualTaxRateForCalcs: s([["2024-12-31", 0.2], ["2025-12-31", 0.25]]),
    annualInvestedCapital: s([["2024-12-31", 400], ["2025-12-31", 0]]),
    annualTotalRevenue: s([["2024-12-31", 1000], ["2025-12-31", 1100]]),
    annualOperatingIncome: s([["2024-12-31", 100], ["2025-12-31", 121]]),
  });
  near(rows[0].roic, 0.2, 1e-12, "ROIC = EBIT x (1 - t) / IC");
  assert.equal(rows[1].roic, null, "no capital, no ROIC");
  near(rows[1].margin, 0.11, 1e-12, "operating margin");
  console.log("Moat data checks passed.");
}

// --- attention fixes from live data ----------------------------------------------
{
  const A = await import("../lib/attention.js");
  assert.equal(A.cleanName("The Coca-Cola Company"), "Coca-Cola");
  assert.equal(A.titleMatches("First Look Media", "Topicus.com"), false, "wrong redirect is rejected");
  assert.equal(A.titleMatches("Topicus", "Topicus.com"), true);
  assert.equal(A.titleMatches("Nvidia", "NVIDIA"), true);
  assert.equal(A.titleMatches("Roper Technologies", "Roper Technologies"), true);
  assert.equal(A.titleMatches("Nestlé", "Nestle"), true, "accents ignored");
  console.log("Attention fixes passed.");
}

// --- academy -------------------------------------------------------------------
{
  const read = (f) => readFileSync(new URL("../public/academy/" + f, import.meta.url), "utf8");
  const ms = { exports: {} };
  vm.runInNewContext(read("sims.js"), { module: ms, Math });
  const S = ms.exports;
  // the justified P/E grid in the Strategy Book (8% cost of capital, 15 years)
  const book = { "2,4": 10.1, "4,4": 7.1, "6,4": 3.3, "2,12": 13.3, "12,12": 21.6, "20,12": 39.3, "10,20": 24.4, "20,20": 60.7, "14,30": 39.2, "20,40": 76.8, "2,8": 12.5, "20,8": 12.5 };
  for (const k in book) { const [g, r] = k.split(",").map((x) => x / 100); near(S.justifiedPE(g, r), book[k], 0.051, "justified P/E " + k); }
  assert.equal(S.justifiedPE(0.08, 0.04), null, "NM when growth destroys too much");
  const fv = S.fairValue(10, 0.1, 20, 0.1);
  near(fv, 200, 1e-9, "fair value");
  near(S.impliedIRR(fv, 10, 0.1, 20), 0.1, 1e-12, "IRR at fair value equals the hurdle");
  near(S.impliedIRR(0.75 * fv, 10, 0.1, 20), 0.165, 0.001, "0.75 x FV gives about 16.5%");
  near(S.needToRecover(0.5), 1, 1e-12);
  assert.equal(S.ruleCheck({ price: 70, fv: 100, weight: 0.05, topUps: 0, sameThesis: 0, category: 0 }).add, "full");
  assert.equal(S.ruleCheck({ price: 80, fv: 100, weight: 0.03, topUps: 0, sameThesis: 0, category: 0 }).add, "starter");
  assert.equal(S.ruleCheck({ price: 80, fv: 100, weight: 0.05, topUps: 0, sameThesis: 0, category: 0 }).add, "no", "starter only under 4%");
  assert.equal(S.ruleCheck({ price: 70, fv: 100, weight: 0.05, topUps: 2, sameThesis: 0, category: 0 }).add, "no", "two top-ups a year");
  assert.equal(S.ruleCheck({ price: 120, fv: 100, weight: 0.12, topUps: 0, sameThesis: 0, category: 0 }).trim, true, "trim when both");
  assert.equal(S.ruleCheck({ price: 105, fv: 100, weight: 0.14, topUps: 0, sameThesis: 0, category: 0 }).trim, false, "no trim at 1.05");
  assert.equal(S.ruleCheck({ price: 120, fv: 100, weight: 0.06, topUps: 0, sameThesis: 0, category: 0 }).trim, false, "no trim under 10%");
  assert.equal(S.sizing(true, true).range, "4–5%");
  const rv = S.review({ start: 1000000, end: 1050000, deposits: 60000, nothing: 1100000, index: 0.08, fees: 4000 });
  near(rv.gapIdle, -0.1097, 0.001, "review gap");
  assert.equal(S.certId("Arne", "2026-11-25"), S.certId(" arne ", "2026-11-25"), "cert id ignores case and spaces");

  // course content: structure, answers in range, exercises point at real simulations
  const json = (f) => JSON.parse(read("content/" + f + ".json"));
  const C = json("course");
  C.modules = C.order.map(json);
  const ui = read("academy.js");
  const { validateModule, validateCourse, cleanHtml } = await import("../lib/academy.js");
  assert.equal(C.modules.length, 6, "six modules");
  const ids = new Set();
  const checkQ = (q, where) => { assert.ok(q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length, "answer in range: " + where + " " + q.q); assert.ok(q.why, "explanation: " + where); };
  C.modules.forEach((m) => {
    assert.deepEqual(validateModule(m, m.slug).errors, [], m.slug + " passes the save check");
    assert.ok(m.lessons.length >= 1, m.slug + " has lessons");
    assert.ok(m.test.length >= 10, m.slug + " has at least ten test questions");
    m.test.forEach((q) => checkQ(q, m.slug));
    m.exercises.forEach((x) => { assert.ok(!ids.has(x.id), "unique exercise id " + x.id); ids.add(x.id); assert.ok(new RegExp("\\b" + x.sim + ": function").test(ui), "simulation exists: " + x.sim); checkQ(x.task, x.id); });
    const pageHtml = read(m.slug + "/index.html");
    assert.ok(pageHtml.includes('data-page="' + m.slug + '"'), "page shell for " + m.slug);
  });
  assert.deepEqual(validateCourse(C).errors, [], "course page passes the save check");
  C.exam.cases.forEach((q) => checkQ(q, "exam"));
  // the save check rejects broken content and strips scripts
  const bad = JSON.parse(JSON.stringify(C.modules[0])); bad.test[0].answer = 9; bad.lessons[0].title = "";
  assert.equal(validateModule(bad, "mindset").errors.length, 2, "two problems found");
  assert.equal(validateModule(C.modules[0], "quality").errors.length > 0, true, "slug must match");
  assert.equal(cleanHtml('<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:x">l</a>'), '<p>Hi</p><a href="#">l</a>');
  console.log("Academy checks passed:", C.modules.reduce((s, m) => s + m.lessons.length, 0), "lessons,", C.modules.reduce((s, m) => s + m.test.length, 0) + C.exam.cases.length, "questions.");
}

// --- academy is admin-only while in progress ----------------------------------
{
  const { gate, makeSession } = await import("../lib/access.js");
  const env = { ACCESS_SECRET: "s", ADMIN_EMAIL: "boss@example.com", ADMIN_KEY: "k" };
  const exp = Date.now() + 864e5;
  const member = await makeSession(env.ACCESS_SECRET, { kind: "personal", email: "m@example.com", exp });
  const admin = await makeSession(env.ACCESS_SECRET, { kind: "admin", email: "boss@example.com", exp });
  const req = (path, s) => new Request("https://x.test" + path, { headers: s ? { cookie: "tc_member=" + s.value } : {} });
  assert.equal((await gate(req("/academy"), env)).status, 302, "anonymous is sent to sign-in");
  assert.equal((await gate(req("/academy/valuation", member), env)).status, 302, "members can't open the Academy yet");
  assert.equal(await gate(req("/academy/valuation", admin), env), null, "admin can");
  assert.equal(await gate(req("/moat", member), env), null, "members still reach the tools");
  assert.equal((await gate(req("/api/academy", member), env)).status, 401, "members can't save");
  assert.equal((await gate(req("/academy/edit", member), env)).status, 302, "members can't open the editor");
  // the save endpoint commits to GitHub with the admin session
  const { default: save } = await import("../api/academy.js");
  const content = JSON.parse(readFileSync(new URL("../public/academy/content/mindset.json", import.meta.url), "utf8"));
  content.summary = "Edited summary";
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => { calls.push([String(u), o.method || "GET", o.body]); return u.includes("?ref=") ? new Response(JSON.stringify({ sha: "abc" })) : new Response(JSON.stringify({ commit: { html_url: "https://github.com/c/1" } })); };
  Object.assign(process.env, env, { GITHUB_TOKEN: "t" });
  const out = {}; const res = { setHeader() {}, status(c) { out.code = c; return res; }, json(b) { out.body = b; } };
  await save({ method: "POST", headers: { cookie: "tc_member=" + admin.value }, body: { key: "mindset", content } }, res);
  globalThis.fetch = realFetch; delete process.env.GITHUB_TOKEN;
  assert.equal(out.code, 200, "saved: " + JSON.stringify(out.body));
  const put = calls.find((c) => c[1] === "PUT"), sent = JSON.parse(put[2]);
  assert.ok(put[0].endsWith("/repos/arneulland/reverse-dcf/contents/public/academy/content/mindset.json"), "right file");
  assert.equal(sent.sha, "abc"); assert.equal(sent.branch, "main");
  assert.equal(JSON.parse(Buffer.from(sent.content, "base64").toString()).summary, "Edited summary", "content committed");
  await save({ method: "POST", headers: { cookie: "tc_member=" + member.value }, body: { key: "mindset", content } }, res);
  assert.equal(out.code, 401, "member session can't save");
  console.log("Academy access and save checks passed.");
}

// --- member overview and codes for a chosen month ---------------------------------
{
  const { makeSession, personalCode } = await import("../lib/access.js");
  const env = { ACCESS_SECRET: "s", ADMIN_EMAIL: "boss@example.com", ADMIN_KEY: "k" };
  Object.assign(process.env, env);
  const exp = Date.now() + 864e5;
  const admin = await makeSession(env.ACCESS_SECRET, { kind: "admin", email: "boss@example.com", exp });
  const member = await makeSession(env.ACCESS_SECRET, { kind: "personal", email: "m@example.com", exp });
  const call = async (h, req) => { const out = {}; const res = { setHeader() {}, status(c) { out.code = c; return res; }, json(b) { out.body = b; } }; await h(req, res); return out; };
  const { default: admApi } = await import("../api/admin.js");
  const a = await call(admApi, { method: "POST", headers: { cookie: "tc_member=" + admin.value }, body: { email: "Ola@Example.com", yymm: "2711" } });
  assert.equal(a.body.personal.code, await personalCode("s", "ola@example.com", "2711"), "same code as one sent by hand");
  assert.equal(a.body.personal.validThrough, "2027-11-30", "valid through the end of that month");
  const { default: memApi } = await import("../api/admin.js");
  let r = await call(memApi, { query: { op: "members" }, method: "GET", headers: { cookie: "tc_member=" + admin.value } });
  assert.deepEqual(r.body, { storage: false, members: [] }, "without a database the page keeps the list itself");
  r = await call(memApi, { query: { op: "members" }, method: "GET", headers: { cookie: "tc_member=" + member.value } });
  assert.equal(r.code, 401, "members can't see the list");
  // with a database (Upstash REST), mocked
  const db = {}, realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => { const [cmd, key, f, v] = JSON.parse(o.body); db[key] = db[key] || {};
    if (cmd === "HSET") db[key][f] = v; if (cmd === "HDEL") delete db[key][f];
    return new Response(JSON.stringify({ result: cmd === "HGETALL" ? Object.entries(db[key]).flat() : 1 })); };
  Object.assign(process.env, { KV_REST_API_URL: "https://db.test", KV_REST_API_TOKEN: "t" });
  r = await call(memApi, { query: { op: "members" }, method: "POST", headers: { cookie: "tc_member=" + admin.value }, body: { member: { email: "Ola@Example.com", name: "Ola", code: "TC-2711-X", validThrough: "2027-11-30", sentAt: "2026-11-25" } } });
  assert.equal(r.body.members.length, 1); assert.equal(r.body.members[0].email, "ola@example.com");
  await call(memApi, { query: { op: "members" }, method: "POST", headers: { cookie: "tc_member=" + admin.value }, body: { action: "delete", email: "ola@example.com" } });
  r = await call(memApi, { query: { op: "members" }, method: "GET", headers: { cookie: "tc_member=" + admin.value } });
  assert.equal(r.body.members.length, 0, "removed");
  globalThis.fetch = realFetch; delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN;
  console.log("Member overview checks passed.");
}

// --- Kelly sizer -------------------------------------------------------------------
{
  const html = readFileSync(new URL("../public/kelly/index.html", import.meta.url), "utf8");
  const mk = { exports: {} };
  vm.runInNewContext(html.match(/<script id="model">([\s\S]*?)<\/script>/)[1], { module: mk, Math });
  const { kelly, growth, size, risk, capFor, scores } = mk.exports;
  // continuous Kelly: growth peaks at edge / variance and is back to zero at twice that
  near(kelly(0.04, 0.09), 0.04 / 0.09, 1e-12, "edge over variance");
  near(growth(2 * kelly(0.04, 0.09), 0.04, 0.09), 0, 1e-12, "twice Kelly earns nothing extra");
  near(growth(kelly(0.04, 0.09) / 2, 0.04, 0.09) / growth(kelly(0.04, 0.09), 0.04, 0.09), 0.75, 1e-12, "half Kelly keeps 3/4 of the growth");
  assert.equal(kelly(-0.01, 0.09), 0, "no edge, no bet");
  near(capFor(15), 3 / 16, 1e-12, "three equal weights"); near(capFor(0), 0.4, 1e-12, "never above 40%");
  assert.deepEqual(Object.values(scores({})).map((x) => +x.toFixed(3)), [0.333, 0.667, 0.333, 0.1], "unanswered counts as cautious");
  const S4 = [0, 1 / 3, 2 / 3, 1], you = { u1: S4[2], u2: S4[1], u3: 0.7, u4: S4[2], u5: 0.1 };
  const base = { years: 5, cash: 0.04, holdings: 15, fraction: 0.5, conf: 0.85 };
  // the two examples on the page: same investor, same confidence, very different businesses
  const lifco = size({ ...base, right: 0.14, wrong: 0, sigma: 0.3, worstFall: 0.4, answers: { b1: 1, b2: 1, b3: S4[2], b4: S4[2], f1: 1, f2: 1, f3: S4[2], f4: S4[2], ...you } });
  const hims = size({ ...base, right: 0.35, wrong: -0.1, sigma: 0.7, worstFall: 0.8, answers: { b1: S4[1], b2: 0, b3: S4[1], b4: S4[1], f1: S4[1], f2: 0, f3: S4[2], f4: 0, ...you, u4: 0 } });
  assert.ok(lifco.final > 0.12 && lifco.final <= capFor(15) + 1e-12, "steady compounder gets a real position: " + lifco.final);
  near(lifco.final, capFor(15), 1e-12, "and is held by the cap");
  assert.ok(hims.final > 0.01 && hims.final < 0.05, "hyped story gets a small one: " + hims.final);
  assert.ok(hims.typed.f > 0.4, "as typed, Kelly was large: " + hims.typed.f);
  assert.ok(hims.p < lifco.p && hims.s > 5 * lifco.s, "weaker evidence and more fragility");
  near(hims.p, hims.pCap, 1e-12, "the evidence cap binds for the young business");
  assert.ok(lifco.steps.every((s, i) => i === 0 || s.f <= lifco.steps[i - 1].f + 1e-12), "each step only reduces the size");
  // the downside floor: half of a 60% fall over five years
  const fl = size({ ...base, right: 0.15, wrong: 0.02, sigma: 0.3, worstFall: 0.6, answers: {} });
  near(fl.wrong, Math.pow(0.7, 1 / 5) - 1, 1e-12, "wrong case floored by history");
  // more holdings, smaller cap
  const l20 = size({ ...base, holdings: 20, right: 0.14, wrong: 0, sigma: 0.3, worstFall: 0.4, answers: { b1: 1, b2: 1, b3: S4[2], b4: S4[2], f1: 1, f2: 1, f3: S4[2], f4: S4[2], ...you } });
  near(l20.final, 3 / 21, 1e-12, "20 other stocks cap one at 14%");
  // risk from price history: a 50% fall and calm months
  const pts = Array.from({ length: 121 }, (_, i) => [new Date(Date.UTC(2016, i, 1)).toISOString().slice(0, 10), i < 60 ? 100 + i : i < 72 ? 159 - (i - 59) * 6.6 : 80 + (i - 72)]);
  const rk = risk(pts);
  assert.ok(rk.worstFall > 0.45 && rk.worstFall < 0.55, "worst fall about half: " + rk.worstFall);
  assert.ok(rk.years > 9.9 && rk.sigma > 0 && rk.sigma < 0.3, "ten years, modest swings");
  assert.equal(risk(pts.slice(0, 6)), null, "too short");
  console.log("Kelly checks passed. Lifco example", (lifco.final * 100).toFixed(1) + "%, Hims & Hers example", (hims.final * 100).toFixed(1) + "%.");
}

// --- Shelf Compass (the Next Read app, copied from arneulland/next-read) ----------------
{
  const read = (f) => readFileSync(new URL("../public/books/" + f, import.meta.url), "utf8");
  const ctx = { module: { exports: {} }, Math, Object, String, Number, Array, JSON };
  const load = (f) => { const m = { exports: {} }; vm.runInNewContext(read(f), { ...ctx, module: m }); return m.exports; };
  const { GENRES, CURATORS, TAGS, BOOKS } = load("books.js");
  const M = load("model.js");
  // tc-text.js adds to TEXT from i18n.js, so run them in one context
  const tctx = { module: { exports: {} }, Object };
  vm.runInNewContext(read("i18n.js") + "\n" + read("tc-text.js"), tctx);
  const { TEXT } = tctx.module.exports;
  assert.ok(BOOKS.length >= 400, "a real shelf: " + BOOKS.length);
  const ids = new Set();
  for (const b of BOOKS) {
    assert.ok(b.id && !ids.has(b.id), "unique id: " + b.id); ids.add(b.id);
    assert.ok(b.t && b.a && b.s && b.y && b.pg > 50, "complete: " + b.t);
    assert.ok(b.g.every((g) => GENRES[g] && GENRES[g].k === b.k), "genres: " + b.t);
    assert.ok((b.tg || []).every((k) => TAGS[k]), "hashtags: " + b.t);
    for (const [cid, src] of b.by || []) assert.ok(CURATORS.some((c) => c.id === cid && c.src[src]), "curator: " + b.t);
  }
  // every text has both languages, including the Torghatten ones
  for (const k of Object.keys(TEXT.en)) assert.ok(k in TEXT.no, "Norwegian text for " + k);
  for (const k of ["docTitle", "eyebrow", "h1a", "h1b", "footFrom", "foot", "foot2"]) assert.ok(TEXT.en[k] && TEXT.no[k], "Torghatten text " + k);
  assert.ok(/Torghatten/.test(TEXT.en.docTitle) && !/Next Read/.test(TEXT.en.foot + TEXT.no.foot), "Torghatten names in the title and footer");
  // the page has every element app.js looks for
  const html = read("index.html"), app = read("app.js");
  for (const [, id] of app.matchAll(/\$\("(\w+)"\)/g)) assert.ok(html.includes('id="' + id + '"') || app.includes('id="' + id + '"'), "index.html has #" + id);
  for (const [, k] of html.matchAll(/data-t(?:-aria)?="(\w+)"/g)) assert.ok(k in TEXT.en, "text for data-t " + k);
  for (const f of ["books.js", "covers.js", "i18n.js", "tc-text.js", "model.js", "app.js", "books.css"]) assert.ok(html.includes("/books/" + f), "index.html loads " + f);
  // model: the blank slate mixes, sliders matter, a consultant gets improvement books
  assert.equal(M.weight(50), 0); assert.equal(M.weight(100), 1);
  const blank = M.pick(M.rank(BOOKS, {}, "2026-12-11"), { n: 25, spread: true, mixKinds: true });
  assert.equal(blank.length, 25); assert.equal(new Set(blank.map((r) => M.authorKey(r.b))).size, 25, "one book per author");
  const nf = M.filter(BOOKS, { kind: "n" });
  const consult = M.pick(M.rank(nf, {}, "x", "consult"), { n: 25, spread: true });
  assert.ok(consult.filter((r) => r.b.g.some((g) => ["consult", "improve", "change"].includes(g))).length >= 10, "consultant picks: " + consult.map((r) => r.b.t));
  const lean = M.pick(M.rank(M.filter(BOOKS, { genres: ["improve"] }), {}, "x", "consult"), { n: 25 });
  assert.ok(lean.some((r) => r.b.id === "the-toyota-way"), "The Toyota Way is among the improvement books");
  const light = M.pick(M.rank(M.filter(BOOKS, { kind: "f" }), { W: 0, D: 0 }, "x"), { n: 5, spread: true });
  assert.ok(light.every((r) => r.b.k === "f" && r.b.W <= 40 && r.b.D <= 35), "light, easy novels");
  const first = M.pick(M.rank(BOOKS, { U: 100 }, "x"), { n: 5 });
  assert.ok(!M.pick(M.rank(BOOKS, { U: 100 }, "x"), { n: 5, read: [first[0].b.id] }).some((r) => r.b.id === first[0].b.id), "read books are left out");
  assert.equal(M.filter(BOOKS, { cur: ["buffett"] }).length, CURATORS.find((c) => c.id === "buffett").n);
  console.log("Shelf Compass checks passed:", BOOKS.length, "books.");
}

// --- access ---------------------------------------------------------------------------
{
  // the new pages are members only
  const { gate, makeSession } = await import("../lib/access.js");
  const env = { ACCESS_SECRET: "s" }, req = (p, s) => new Request("https://x.test" + p, { headers: s ? { cookie: "tc_member=" + s.value } : {} });
  const member = await makeSession("s", { kind: "member", email: "m@example.com", exp: Date.now() + 864e5 });
  for (const p of ["/kelly", "/books", "/books/books.js", "/books/app.js"]) assert.equal((await gate(req(p), env)).status, 302, p + " needs a member");
  // the Kelly sizer is admin-only until it's released
  const envA = { ACCESS_SECRET: "s", ADMIN_EMAIL: "boss@example.com" };
  const adminS = await makeSession("s", { kind: "admin", email: "boss@example.com", exp: Date.now() + 864e5 });
  assert.equal(await gate(req("/kelly", adminS), envA), null, "admin can open the Kelly sizer");
  assert.equal((await gate(req("/api/search?q=x"), env)).status, 401);
  assert.equal((await gate(req("/kelly", member), envA)).status, 302, "members can't open the Kelly sizer yet");
  for (const p of ["/books", "/books/books.js", "/api/search?q=x"]) assert.equal(await gate(req(p, member), env), null, p + " open to members");
  {
    const tc = readFileSync(new URL("../public/assets/tc.js", import.meta.url), "utf8");
    assert.ok(/href: "\/kelly"[^}]*admin: true[^}]*soon: true/.test(tc), "Kelly is admin-only and marked as coming soon in the tool registry");
  }
  const mw = readFileSync(new URL("../middleware.js", import.meta.url), "utf8");
  for (const p of ['"/kelly"', '"/books/:path*"']) assert.ok(mw.includes(p), "middleware matches " + p);
  assert.ok(readdirSync(new URL("../api/", import.meta.url)).length <= 11, "11 functions at most, so middleware still fits the Hobby plan's 12");
  console.log("Access checks passed.");
}

// --- serial acquirers and the earnings measure -------------------------------
{
  const { acquirerFor, ACQUIRERS } = await import("../lib/acquirers.js");
  const a = acquirerFor("csu.to");
  assert.ok(a.serial && a.fcfa2s, "Constellation is a serial acquirer with FCFA2S data");
  assert.equal(a.fcfa2s.rows.at(-1).fcfa2s, 1683e6, "FY2025 FCFA2S, US$ million as reported");
  near(a.fcfa2s.rows.at(-1).fcfa2s / a.fcfa2s.rows.at(-1).shares, 79.4, 0.1, "CSU FCFA2S per share 2025");
  const cagr = Math.pow((1683 / 559), 1 / 7) - 1;
  near(cagr, 0.17, 0.005, "CSU FCFA2S growth 2018 to 2025 is about 17%");
  assert.ok(acquirerFor("LIFCO-B.ST").serial && !acquirerFor("LIFCO-B.ST").fcfa2s, "flagged without data");
  assert.ok(!acquirerFor("MSFT").serial, "ordinary companies aren't flagged");
  for (const [sym, e] of Object.entries(ACQUIRERS)) {
    const yrs = e.rows.map((r) => r.year);
    assert.ok(yrs.every((y, i) => i === 0 || y === yrs[i - 1] + 1), sym + " years are consecutive");
    assert.ok(e.rows.every((r) => r.v > 0 && r.shares > 0), sym + " has positive figures");
  }
  // Topicus reports in euros and trades in Canadian dollars; the page converts.
  assert.equal(ACQUIRERS["TOI.V"].currency, "EUR");

  const csu2 = await company("CSU.TO", false);
  assert.equal(csu2.serial, true);
  assert.equal(csu2.fcfa2s.currency, "USD");
  assert.equal(csu2.fcfa2s.rows.length, 8);
  assert.ok(Date.parse(csu2.monthly[0][0]) <= Date.parse("2018-02-01"), "price history reaches back to the first FCFA2S year");
  assert.equal(csu2.annual.at(-1).eps, 24.15, "annual earnings per share");
  assert.equal(csu2.ttm.eps, 27.3, "trailing earnings per share");
  const sp2 = await company("SPLT", false);
  assert.equal(sp2.serial, false); assert.equal(sp2.fcfa2s, null);
  console.log("Serial acquirer checks passed.");
}

// --- second-source checks ---------------------------------------------------
{
  const { crossCheck } = await import("../lib/verify.js");
  const { stooqSymbol, parseQuote } = await import("../lib/stooq.js");
  assert.equal(stooqSymbol("MSFT", "USD"), "msft.us");
  assert.equal(stooqSymbol("BRK-B", "USD"), "brk-b.us");
  assert.equal(stooqSymbol("SAP.DE", "EUR"), "sap.de");
  assert.equal(stooqSymbol("CSU.TO", "CAD"), null, "Toronto isn't covered by Stooq");
  assert.equal(stooqSymbol("KOG.OL", "NOK"), null);
  assert.deepEqual(parseQuote("Symbol,Date,Close\nMSFT.US,2026-12-11,412.5\n"), { date: "2026-12-11", close: 412.5 });
  assert.equal(parseQuote("Symbol,Date,Close\nXX.US,N/D,N/D\n"), null);

  const good = crossCheck({ price: 100, stooq: { date: "2026-12-11", close: 100.8 }, overlap: [{ date: "2025-12-31", yahoo: 4.4e9, edgar: 4.35e9 }], internal: [{ date: "2025-12-31", reported: 4.4e9, derived: 4.4e9 }] });
  assert.equal(good.status, "ok"); assert.deepEqual(good.sources, ["Stooq", "SEC EDGAR"]);
  const badPrice = crossCheck({ price: 100, stooq: { date: "2026-12-11", close: 90 } });
  assert.equal(badPrice.status, "warn", "an 11% price gap is flagged");
  const badFcf = crossCheck({ price: 100, overlap: [{ date: "2024-12-31", yahoo: 3.9e9, edgar: 3.0e9 }] });
  assert.equal(badFcf.status, "warn", "a 30% cash flow gap is flagged");
  assert.equal(badFcf.items[0].year, 2024);
  const alone = crossCheck({ price: 100, internal: [{ date: "2025-12-31", reported: 1e9, derived: 1.001e9 }] });
  assert.equal(alone.status, "single", "internal consistency alone doesn't count as a second source");
  assert.equal(crossCheck({ price: 100, internal: [{ date: "2025-12-31", reported: 1e9, derived: 1.3e9 }] }).status, "warn", "broken Yahoo fields are flagged");

  const csu3 = await company("CSU.TO", false);
  assert.equal(csu3.check.status, "single", "Toronto has no second price source and no SEC filings");
  const sp3 = await company("SPLT", true);
  assert.ok(sp3.check.items.some((i) => i.id === "price" && i.ok), "SPLT price matches Stooq");
  assert.ok(sp3.check.items.filter((i) => i.id === "fcf").length >= 1, "SPLT cash flow is compared with SEC filings");
  console.log("Second-source check passed.");
}

// --- front page: snapshot and feed ---------------------------------------------
{
  const { snapshot } = mod.exports;
  const csu4 = await company("CSU.TO", false);
  const sn = snapshot(csu4);
  assert.equal(sn.basis, "fcfa2s");
  near(sn.hist.cagr, 0.1636, 0.001, "CSU FCFA2S per share trend 2018-2025");
  near(sn.hist.recent.cagr, 0.1372, 0.001, "CSU last five years");
  near(sn.priced, 0.1302, 0.001, "CSU priced-in growth");
  near(sn.ret, 0.093, 0.001, "CSU return if the slower pace repeats");
  assert.equal(sn.verdict, "same", "9.3% against 9% required is fair");
  near(sn.mult, 30.1, 0.1, "snapshot multiple");
  const sp4 = snapshot(await company("SPLT", false));
  assert.equal(sp4.basis, "fcf"); assert.ok(sp4.priced != null && sp4.hist, "ordinary company uses free cash flow");
  assert.equal(snapshot(null), null);

  const { parseFeed, latestPosts } = await import("../lib/feed.js");
  const posts = await latestPosts(5);
  assert.equal(posts.length, 2, "an item without a link is dropped");
  assert.equal(posts[0].title, "The Three-Page Deep Dive: Topicus");
  assert.equal(posts[0].date, "2026-12-11");
  assert.equal(posts[0].summary, "Four questions, three pages. What Topicus earns for its owners & what it costs.");
  assert.deepEqual(parseFeed("not xml"), []);
  const out = {}; const res = { setHeader() {}, status(c) { out.code = c; return this; }, json(b) { out.body = b; } };
  await (await import("../api/health.js")).default({ query: { feed: "1" } }, res);
  assert.equal(out.code, 200); assert.equal(out.body.posts.length, 2, "front page feed comes from /api/health?feed=1");
  // Low-base check: Coca-Cola's reported FCF per share was cut by one-off payments (2021-25 from StockAnalysis).
  const { lowBase } = mod.exports;
  const ko = lowBase([2.59, 2.19, 2.25, 1.10, 1.23], 1.23);
  assert.ok(ko && Math.abs(ko.median - 2.19) < 1e-9 && ko.below > 0.4, "KO-style one-off year is flagged against the median");
  assert.equal(lowBase([2.59, 2.19, 2.25, 2.4, 2.3], 2.2), null, "a normal year is not flagged");
  assert.equal(lowBase([1, 2], 0.1), null, "too little history: no flag");
  assert.equal(lowBase([2, 2, 2, 2, 2], -1), null, "negative base is handled elsewhere");
  console.log("Front page checks passed.");
}
