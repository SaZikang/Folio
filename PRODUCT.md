# Product
<!-- impeccable:product-schema 1 -->
## Platform
web
## Stack
Delegated by user: Next.js, TypeScript, Supabase Postgres/Auth, Vercel.
## Users
Individuals tracking personal finances across devices with independent accounts.
## Product Purpose
Track cash, stocks, gold and Pokémon in one base currency (MYR default), budgets and PDF reports.
## Capabilities and Constraints
Email/password; persistent sessions; RLS; encrypted provider keys; no demo records; manual market refresh plus an approved 23:59 Malaysia daily close; per-user preferences; CSV preview/mapping/import rollback; responsive navigation; no toasts.
Confirmed signup preference: immediate email/password signup without email ownership verification; email confirmation is disabled at the owner's explicit request.
Confirmed accounting: only income and expenses affect cash. Purchases and sales do not affect cash. Net assets sum cash and current holdings. Average-cost realized gains, separate gold purchase lots.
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
