# Product
<!-- impeccable:product-schema 1 -->
## Platform
web
## Stack
Delegated by user: Next.js, TypeScript, Supabase Postgres/Auth, Vercel.
## Users
Individuals tracking personal finances across devices with independent accounts.
## Product Purpose
Track cash, stocks, gold and Pokémon in one base currency (MYR default), budgets and PDF/CSV reports.
## Capabilities and Constraints
Email/password; persistent sessions; RLS; encrypted provider keys; no demo records; manual market refresh plus an approved 23:59 Malaysia daily close; per-user preferences; CSV preview/mapping/import rollback; responsive navigation; no toasts.
Confirmed signup preference: immediate email/password signup without email ownership verification; email confirmation is disabled at the owner's explicit request.
Confirmed accounting: only income and expenses affect cash. Purchases and sales do not affect cash. Net assets sum cash and current holdings. Average-cost realized gains, separate gold purchase lots.

### Notification imports and category rules

User-confirmed additions: iPhone Shortcut connections can send selected TNG and RYT payment notification text to Folio. The web app does not read phone notifications itself. Imports support preview, duplicate protection and review of uncertain payments. Security messages, promotions, incomplete payments and wallet top-ups are ignored.

The per-account confirmation preference can require a Yes/No decision before each payment affects Cash Flow. Yes requires a category; No dismisses the payment. Unanswered payments stay outside totals and remain available in Cash Flow's Automatic imports. Completed outgoing transfers to other recipients count as spending; transfers to the user's saved own name are ignored, allowing for differences in case and spacing. Unknown or masked recipients, and transfers before an own name is saved, wait for review.

Users can create, edit and delete merchant/recipient keyword rules that suggest Food, Transportation or Entertainment. Matching ignores case and extra spaces; the longest matching keyword wins. Category suggestions never bypass a required confirmation.

### Monthly budget

Cash Flow supports one total monthly spending budget with a chosen amount and currency. Existing category budgets are combined for display until the user saves the total monthly budget. Budget calculations preserve the existing cash accounting and base-currency conversion rules.

### Holdings sorting

Stocks, Gold and Pokémon holdings can be sorted in either direction by current unit price, total value, name, first-added date, quantity or unrealized gain/loss. Each page retains its chosen order while navigating in the current session. Monetary comparisons use the selected base currency; unavailable valuations sort last. First-added date uses the earliest saved purchase timestamp, separately from its transaction date. Sorting does not change transactions or cost basis.

### Report exports

Reports support PDF and CSV downloads for the selected reporting period. CSV exports include summary totals, account valuations and period transactions with explicit currencies and units. Both formats use the same report calculations and valuation methodology. Exported descriptions are escaped to prevent spreadsheet formula interpretation.

## Brand Commitments
Premium minimal black/white finance UI, restrained rounded cards, colored asset indicators, gains green and losses red. Product name undecided; Folio is a working name.
## Accessibility & Inclusion
Keyboard operability and reduced-motion support. English; locale-aware dates.

Gold entry uses grams and purchase/sale price per gram. CSV import actions belong near the bottom of each ledger page.

Chart history is based on entered transaction dates, including backdated entries. Investment history uses immutable daily closing prices/FX captured at 23:59 Malaysia time. Today remains live until close; backdated purchases use weighted purchase cost until the first saved market observation. The first ever entry starts at zero, while later windows retain carried balances. Legacy FX gaps use the available saved rate set and are labelled.

Pokémon pricing uses PkmnPrices with TCGPlayer USD market prices and distinct condition/printing identities. Search covers names, printed numbers and set filters. User-specific credentials are encrypted. Free-plan restrictions remain explicit; provider history and daily-average comparisons appear only when available. Legacy holdings retain their original trade records and can be linked to an exact catalog card.


Investment-page summary order is Portfolio value, Today's gain / loss, then Unrealized gain / loss. Daily P/L uses provider daily price changes on current units and base-currency conversion; missing/stale comparisons remain unavailable. Realized sale accounting stays in history and reports.


The approved November 4 refinement borrows the reference’s cool light canvas, white cards/navigation and lavender selection while preserving all page arrangements, financial behavior and dark mode. Fast staggered card entrances, a Folio capsule intro and inline loading-to-success feedback cover entry, budget, recurring and CSV submission flows. Success reflects completed persistence; errors retain the draft. Reduced motion is supported.


Cash-flow history plots month-to-date cumulative income and expenses. Totals carry forward on days without transactions and reset on each calendar month's first day. Every graph range includes earlier transactions from its displayed months, even outside the range's start. Lifetime net cash, investment history and report period totals retain their existing accounting. Cash-flow lines use steps to show exact changes on transaction dates without drifting between entries.


## Transfer decisions and monthly Gamble net

Every recognised completed outgoing RM/MYR payment or transfer waits for explicit Yes/No. Yes offers Food, Transportation, Entertainment or Shopping; manual merchant keyword rules remain case-insensitive and put the matching choice first. Exact outgoing transfers to the configured own name (SA ZIKANG) are ignored. No amount-bearing RM/MYR notification means no new review item.

Received money is retained as a pending income decision, never counted before approval. Its API receipt uses income_confirmation_required, presentation=notification and a durable review_url. Income choices are Allowance, Tuition, Trading and Gamble. Folio Notifications links to the pending item in Cash Flow. Native iPhone Notification Centre delivery/actions require a separately configured and tested Shortcut; this release does not alter the phone automation.

Cash Flow review lists only unanswered events. Saved and dismissed decisions disappear from the review inbox; resolved Folio notifications become read. Device retries remain idempotent and account/source scoped.

Gamble is physically stored as one signed monthly net cash entry per account, using the account currency. Positive totals are income, negative totals expenses, zero totals remain a zero Gamble summary. The latest saved Gamble transaction supplies the displayed date. Further Gamble saves merge into that entry, replacing the previous ledger rows and updating import links. Private recovery snapshots are retained without exposing the originals in transaction history. Editing/deleting the monthly row edits/deletes the monthly summary, not individual wagers. Mixed-source consolidated rows are detached from an individual CSV import, so undoing one CSV cannot delete the combined total.


## Compact monthly Cash Flow — December 14, 2026

Cash Flow leads with monthly expenses and one expense-category doughnut. Hover, keyboard focus and touch show the category amount and share. The adjacent summary consolidates money in, net cash flow, remaining budget and daily allowance, with the existing monthly budget edit/remove controls. Remaining budget is the configured monthly limit converted into the workspace currency minus this month's expenses. Daily allowance divides a positive remainder by calendar days left including today; an exceeded budget shows the negative remainder and a zero daily allowance. Missing budget/rates show an unavailable value rather than a spending allowance.

Transaction filters live behind one filter icon, with search, type, dates, category and reset controls. History shows the newest ten saved transactions first and expands ten at a time. Prior-month archives and pending-import review remain available. Only the top-right Add transaction action is shown on Cash Flow. Shared navigation uses the same dark active pill on Overview and all other pages, small text is enlarged, and the decorative overview illustration has been removed.


### Shared asset workspace — December 14, 2026 (MYT)

Stocks, Gold and Pokémon use the same light Cash Flow workspace structure: equal-height portfolio chart and summary cards, followed by full-width holdings and activity. Cost, value, unrealized return and portfolio share appear together beside the chart; daily movement and genuine asset history/timeframes remain available. Search/type/date controls open from a compact filter icon. The header retains Add holding and Refresh prices; per-holding sell/edit/link actions remain.

Stock identity tiles use bundled logos for APLD, IREN, MU, NOW, NVDA, ORCL and SOFI, sourced from Financial Modeling Prep's public company image endpoint. Other valid tickers can request a logo from that endpoint; an unavailable image falls back to ticker initials. Pokémon card images remain, with an asset icon when absent. Gold uses a gem icon. No accounting, notification-import or database rules change.
