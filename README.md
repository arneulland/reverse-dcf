# Members' Corner

Torghatten Capital's tool platform. Each tool is one page under `public/`:

| Page | Tool |
|---|---|
| `/` | Front page: compact tiles grouped like the sidebar. Old reverse DCF links (`/?t=CSU.TO`) redirect to `/reverse-dcf`. |
| `/reverse-dcf` | Members only. Works backwards from a share price to the free cash flow growth it assumes |
| `/attention` | Members only. Attention score: how much a stock is talked about, 1 to 100 |
| `/diversification` | Members only. Diversification simulator: how much edge concentration needs |
| `/held` | Members only. Would you have held: every big fall in a stock's history, and what selling cost |
| `/moat` | Members only. Moat test (Dorsey, 7 Powers) and 12-question checklist, saved in the browser |
| `/compounding` | Members only. Compounding calculator, the web version of `Compounding.xlsx` |
| `/kelly` | Members only. Kelly sizer: position size from the odds, after a reality check on overconfidence, fragility and portfolio size |
| `/books` | Members only. Shelf Compass: the [Next Read](https://github.com/arneulland/next-read) book finder, with 500+ books, roles, topics, recommenders and six sliders |

Shared look and navigation live in `public/assets/tc.css` and `public/assets/tc.js`.
`tc.js` holds the tool registry (`TOOLS` and `GROUPS`). The grouped sidebar and the tiles on
the front page both read it, so a new tool is:

1. Add `public/<name>/index.html` with `<div id="tc-top" data-nav></div>` and the two shared files.
2. Add one entry to `TOOLS` in `tc.js` (name, group, icon, accent colour, one-line description).
3. Add the path to `GATED` in `lib/access.js` and to the matcher in `middleware.js`.

On screens under 900px the sidebar becomes a drawer. On wider screens it can be collapsed to icons.

## Attention score

`api/attention.js` and `lib/attention.js`. Free sources, no keys:

- **Wikipedia** page views (Wikimedia API), average of the last 30 days.
- **Google News** RSS, stories in the last 7 days. The feed caps at 100 items.
- **Reddit** mentions in the last 24 hours, from ApeWisdom. US tickers only.
- **StockTwits** watcher count. US tickers only, and it can block cloud servers.

Each source gets 0 to 100 points on a log scale (`ANCHORS`), and the score is a
weighted average (`WEIGHTS`) of the sources that answered. Sources that fail are
shown as unavailable rather than breaking the score.

## Kelly sizer

All in `public/kelly/index.html`; the model is the `<script id="model">` block and is tested in
`test/run.js`. Kelly for a stock is roughly expected return above cash divided by variance. Before
sizing, the answers pull the stated confidence toward 50% (calibration), cap it by the business's
record, trim a bold upside, floor the downside at half the worst historical fall, and add a chance of
a permanent 80% loss. Then it bets a fraction of Kelly and caps one position at three equal weights,
40% at most. Picking a stock fills the worst fall and the yearly swings from `/api/history`.

## Shelf Compass

Shelf Compass is the same app as [Next Read](https://github.com/arneulland/next-read), in the Members' Corner look.
These five files in `public/books/` are copies of the files with the same names in that repository, and
aren't edited here: `books.js` (the catalog), `covers.js` (the chosen covers), `i18n.js` (English and
Norwegian text), `model.js` (the matching) and `app.js` (the page).

What differs on this site lives in two files of its own:

- `tc-text.js` replaces a few texts, such as the page title and the footer.
- `books.css` is Next Read's layout in the night palette.

To bring in new books or changes from Next Read, copy the five files over again and run `npm test`. The
test checks the catalog, that every text has a Norwegian version, and that `index.html` has every element
`app.js` looks for. If Next Read's `index.html` gains new elements, add them to `public/books/index.html` too.

Covers come from Open Library: `covers.js` holds a checked cover for most books, and the page looks up the
rest in the visitor's browser.

# Reverse DCF

Works backwards from a share price to the growth in free cash flow per share
the price already assumes. Readers search for a company, and the app fetches
the price and cash flow history and does the rest.

## What's in here

| Path | What it does |
|---|---|
| `public/reverse-dcf/index.html` | The whole page: layout, model, charts, English and Norwegian text |
| `api/search.js` | Company and ticker search |
| `api/company.js` | Price, cash flow history, share count, and exchange rate for one ticker |
| `api/health.js` | Shows which data sources respond. Open it after you deploy |
| `lib/` | Yahoo Finance client, SEC EDGAR client, and the data assembly |
| `test/` | Checks, mock data, and a local server |

There are no dependencies and no build step.

## Deploy to Vercel

1. Create a GitHub repository and push this folder to it.
2. On vercel.com, select **Add New**, then **Project**, and import the repository.
   Keep the defaults and select **Deploy**.
3. Optional: under **Settings**, then **Environment Variables**, add
   `SEC_USER_AGENT` with a value like `reverse-dcf you@example.com`. The SEC
   asks for a contact address on requests to EDGAR.
4. Open `https://<your-project>.vercel.app/api/health`. Each source should show
   `"ok": true`.

Link to a specific company from a post with `?t=`, for example
`https://<your-project>.vercel.app/reverse-dcf?t=CSU.TO`.

To show a link back to your Substack, set `SUBSTACK_URL` near the top of the
second script in `public/reverse-dcf/index.html`.

## Run it locally

```
npm test              # model and data checks
npm run dev           # live data, http://localhost:3000
MOCK=1 npm run dev    # mock data, no network needed
```

## Data sources and their limits

- **Yahoo Finance** (unofficial web endpoints, no key): search, prices, about
  four fiscal years of cash flow, and trailing twelve months. Covers most
  exchanges, including Toronto and Oslo. Yahoo doesn't document or guarantee
  these endpoints, and it can rate-limit cloud servers. Responses are cached
  for an hour at the edge to keep request volume low.
- **SEC EDGAR** (official, free): extends history to ten years or more for
  companies that file a 10-K. Not available for foreign listings.

If a source fails, the page says so and readers can still enter their own
numbers or open the built-in Constellation Software example.

To switch to a paid provider later, replace the three functions in
`lib/yahoo.js` (`search`, `chart`, `fundamentals`). Nothing else changes.

## The model

All maths is in `public/assets/model.js`, shared by the Reverse DCF page and the front page.

Value today = dividends you collect + everything after, discounted at the return you require:

1. **Years 1 to N (10):** cash flow per share grows at g. The company pays out its current dividend share of it. Buybacks aren't payout: they show up as faster growth per share, in the forecast and in the track record, so they aren't counted twice.
2. **Years N+1 to N+10:** growth fades in a straight line to 3%, and the payout rises to 100%, because a business that grows slowly no longer needs its cash.
3. **After that:** 3% a year forever, all paid out, worth `(1+3%)/(r-3%)` times cash flow.

The page solves for g. There's no exit multiple to guess: the multiple the stock would trade at in year N is an output, shown against the multiples it has traded at before. The only input is the required return (default 9%); years of growth (5 to 15) and stock-based pay sit under "Fine-tune".

Free cash flow is cash from operations minus capital expenditure, minus stock-based pay where the data has it. Acquisition spending isn't deducted.

### Track record and verdict

- **Trend growth**, not first-to-last: the slope of a log-linear fit through up to ten fiscal years (`historyStats()`). One odd year at either end moves it a little, not a lot. Needs four positive years over three years or more, and a positive latest year.
- **Last five years**, when there are at least eight years, so a change of pace shows.
- **Business vs share count:** per-share growth split into growth in total cash flow and the change in the share count (buybacks or dilution).
- **Verdict:** the return you'd earn at today's price if the company keeps the slower of its ten-year and five-year pace (`returnIf()`), against the return you require. Within one point counts as fair.
- **Years priced:** how many years of growth at that pace the price pays for before the fade (`yearsPriced()`), capped at 30.

### Starting point

`baseCheck()` compares the starting figure with the median of the last five years. More than 35% below it is a likely one-off (Coca-Cola's 2024 IRS deposit and 2025 fairlife payment); well above it, allowing for normal growth, is a likely cyclical peak. Either way the page offers a one-click "use the typical year".

### Measures by company type

- **Serial acquirers** with company-reported FCFA2S open on it (`lib/acquirers.js`).
- **Banks and insurers** (industry from Yahoo search) open on earnings, because their cash flow mixes in customers' money. Visa and Mastercard ("Credit Services") are not treated as banks.
- **Everyone else** opens on free cash flow after stock-based pay.

### Missing SEC share counts

Some filers (Visa) tag share counts per share class, so SEC years have cash flow but no share count. Those years get an estimate: the oldest known count rolled back at the pace of the known years (capped at 5% a year), flagged as `shares_estimated` and shown on the page. The share-count trend only uses real counts.

## Member access

Set these in Vercel (Production and Preview), then redeploy:

| Variable | What it is |
|---|---|
| `ACCESS_SECRET` | Long random string. Signs every code and session. Change it to cut all access. |
| `ADMIN_EMAIL` | Your email. Only this address can open `/admin`. |
| `ADMIN_KEY` | Your admin password. Sign in at `/admin` with `ADMIN_EMAIL` and this. |
| `REVOKED_EMAILS` | Optional. Comma-separated emails that lose access. |

## Academy editor

The course content lives in `public/academy/content/*.json`. Sign in as admin and open any Academy page; the **Edit** button opens `/academy/edit`, where you change lessons, exercises, the assignment and the test, and click **Save and publish**.

Saving commits the JSON file to GitHub, and Vercel redeploys in a minute or two. It needs one environment variable in Vercel:

- `GITHUB_TOKEN`: a fine-grained personal access token with **Contents: Read and write** on `arneulland/reverse-dcf` only.
- Optional: `GITHUB_REPO` (default `arneulland/reverse-dcf`) and `GITHUB_BRANCH` (default `main`).

Locally, run the dev server with `ACADEMY_LOCAL_WRITE=1` to save to disk instead.

## Measures: free cash flow, earnings and FCFA2S

The page lets you choose what the price is compared with.

- **Free cash flow** and **Earnings** (diluted EPS) come from Yahoo.
- **FCFA2S** (free cash flow available to shareholders) is the company's own non-IFRS measure, used by
  Constellation Software, Topicus and Lumine. Yahoo doesn't carry it, so the figures live in
  `lib/acquirers.js` and are copied from each company's annual results release. Those three open on FCFA2S.
  Other serial acquirers (Lifco, Addtech, Indutrade, Lagercrantz, Halma, Roper, TransDigm) show a warning instead.

To add a company, add an entry to `ACQUIRERS` with its reporting currency, the yearly FCFA2S in millions and the
weighted average shares the company uses for per-share figures. Use the figure as shown in the latest release that
includes the year. Check that the currency matches Yahoo's financial currency for the ticker, or the page won't offer it.

### FCFA2S data

| Company | Years | Source |
|---|---|---|
| Constellation Software (US$m) | 2018 to 2025 | Annual results releases for FY2019, FY2020, FY2022, FY2024 and FY2025 and the Q4 2025 MD&A. Shares: 21.2m as reported |
| Topicus.com (EUR m) | 2022 to 2025 | Joint Constellation/Topicus releases for FY2022, FY2023 and FY2025. Per share uses basic weighted shares. 2022 is the 54.5 shown in the FY2023 release (the FY2022 release said 54.2) |
| Lumine Group (US$m) | 2022 to 2025 | Releases for FY2023 and FY2025. The share count rose from about 73m to about 256m in 2024, so growth is only measured from 2024 |

These are manual copies. Check them against the next release before quoting them.

## Members' front page

`public/index.html` is the portal home. A member types a company and gets a one-screen snapshot: what you pay, what the price assumes, what the company has delivered, a verdict and a data-check chip. Next-step buttons carry the ticker to the other tools.

- **Shared model.** `public/assets/model.js` holds the reverse-DCF maths and `snapshot(data)`. The Reverse DCF page and the front page both load it, so the two never disagree. `test/run.js` loads the same file.
- **Watchlist and Start here.** Stored in this browser only (`tc-watch`, `tc-watch-cache`, `tc-steps` in `localStorage`). Verdicts refresh on every visit. Cross-device lists need a database and are not built yet.
- **Newsletter feed.** `GET /api/health?feed=1` returns the latest Substack posts (`lib/feed.js`, cached 30 minutes). It lives in `health.js` because the Hobby plan caps the project at 12 functions and `middleware.js` counts as one.
- **Non-members.** The lookup is disabled and points to `/join`. The gated APIs stay gated.
