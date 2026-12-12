// Serial acquirers report "free cash flow available to shareholders" (FCFA2S).
// It is the company's own non-IFRS measure: cash from operations after interest,
// lease payments and capital spending, minus the share that belongs to minority
// holders, and before any spending on acquisitions. Yahoo doesn't carry it, so
// the figures below are copied from each company's annual results release.
//
// Values are in millions of the reporting currency. `shares` are the weighted
// average shares the company itself uses for per-share figures, in millions.
// Release used for each year is listed in README.md under "FCFA2S data".
export const ACQUIRERS = {
  "CSU.TO": {
    name: "Constellation Software",
    currency: "USD",
    rows: [
      { year: 2018, v: 559, shares: 21.2 }, { year: 2019, v: 590, shares: 21.2 },
      { year: 2020, v: 989, shares: 21.2 }, { year: 2021, v: 883, shares: 21.2 },
      { year: 2022, v: 853, shares: 21.2 }, { year: 2023, v: 1160, shares: 21.2 },
      { year: 2024, v: 1472, shares: 21.2 }, { year: 2025, v: 1683, shares: 21.2 },
    ],
  },
  "TOI.V": {
    name: "Topicus.com",
    currency: "EUR",
    // Per share uses basic weighted shares, because FCFA2S already deducts the
    // part that belongs to the non-controlling holders. The 2022 figure is the
    // 54.5 shown in the 2023 release; the original 2022 release said 54.2.
    rows: [
      { year: 2022, v: 54.5, shares: 80.489 }, { year: 2023, v: 123.4, shares: 81.890 },
      { year: 2024, v: 177.4, shares: 82.766 }, { year: 2025, v: 218.7, shares: 83.212 },
    ],
  },
  "LMN.V": {
    name: "Lumine Group",
    currency: "USD",
    // The share count rose from about 73 million in 2023 to about 256 million in
    // 2025, so per-share figures before 2024 aren't comparable with later years.
    // 2024 uses diluted weighted shares (255.8m); basic was 214.2m.
    comparableFrom: 2024,
    rows: [
      { year: 2022, v: 30.3, shares: 63.583 }, { year: 2023, v: 88.8, shares: 72.499 },
      { year: 2024, v: 85.7, shares: 255.804 }, { year: 2025, v: 217.0, shares: 256.620 },
    ],
  },
};

// Companies that grow mainly by buying other companies. Reported free cash flow
// is taken before that spending, so these get a warning even without FCFA2S data.
const SERIAL = new Set(["CSU.TO", "TOI.V", "LMN.V", "LIFCO-B.ST", "ADDT-B.ST", "INDT.ST", "LAGR-B.ST", "HLMA.L", "ROP", "TDG"]);

export function acquirerFor(symbol) {
  const s = String(symbol || "").toUpperCase();
  const e = ACQUIRERS[s];
  return {
    serial: SERIAL.has(s) || !!e,
    fcfa2s: e
      ? {
          name: e.name, currency: e.currency, comparableFrom: e.comparableFrom ?? null,
          rows: e.rows.map((r) => ({ year: r.year, date: `${r.year}-12-31`, fcfa2s: r.v * 1e6, shares: r.shares * 1e6 })),
        }
      : null,
  };
}
