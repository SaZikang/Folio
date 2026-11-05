# Folio

A personal finance workspace for cash flow, stocks, gold and Pokémon. Built with Next.js, TypeScript, Supabase and Vercel. Accounts begin empty.

## Current deployment

- App: https://folio-finance-zikang.vercel.app
- Vercel project: `folio-finance` (`prj_W1Vrv7wDj0r05k5qIknYO7Bm8Hj0`)
- Production deployment: `dpl_5mbJWPaWDn7EGhpRTjwGWEyJx4qP`, **READY**, Next.js on Node.js 24.
- Supabase project: **Folio**, `oufirgbxpohqjecepwql`, Singapore, StoX organization.
- The database, RLS, Realtime publication, daily maintenance and `finance-api` Edge Function have been provisioned.
- Production is accessible through Folio's email/password login. Vercel Authentication remains enabled for Preview deployments.
- The remote Auth Site URL is `https://folio-finance-zikang.vercel.app`. Its redirect allowlist includes that origin, `http://localhost:3000` and `http://127.0.0.1:3000`.
- Email/password signup is immediate: the owner explicitly chose to disable email confirmation. New accounts continue directly to onboarding; no email provider is needed for this flow.

## Run locally

Requires Node.js 24 and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

The supplied `.env.example` already contains the two public values for the provisioned Folio project, so copying it is enough for this project. Replace them when using a different Supabase project. `.env.local` is ignored and must stay out of source uploads.

```env
NEXT_PUBLIC_SUPABASE_URL=https://oufirgbxpohqjecepwql.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<project publishable key>
```

The publishable key is browser-safe; database RLS restricts records to the signed-in owner. Provider keys and the Supabase service role never belong in `NEXT_PUBLIC_` variables or Vercel configuration.

## Verify

```sh
npm run typecheck
npm run typecheck:edge
npm test
npm run build
```

The frontend and Edge Functions use the same accounting logic. After editing `lib/finance.ts` or `lib/closing-time.ts`, run `npm run sync:finance`. The build rejects an out-of-date backend copy. CI runs type checks, accounting/report/import tests and the production build.

`tests/sql/database-integrity.sql` is an optional integration test for a dedicated test database. It creates fixture users inside a transaction and rolls everything back, including the account-deletion cascade check. Read the script and obtain database-owner approval before running it against a hosted project. It never targets a real account.

## Supabase setup or recovery

For a new project, use the Supabase CLI and run from this folder:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase functions deploy finance-api --project-ref YOUR_PROJECT_REF
supabase functions deploy daily-close --project-ref YOUR_PROJECT_REF --no-verify-jwt
```

This checkout's migration versions match the migration history already applied to Folio. Do not reset the live database. `supabase/config.toml` contains the local authentication defaults; linking a remote project does not apply remote Auth settings automatically.

In **Authentication → URL Configuration**, set Site URL to your production app origin and allow that origin plus your local development origin as redirect URLs. For this deployment, the production origin is `https://folio-finance-zikang.vercel.app`. In **Authentication → Providers**, keep email/password enabled and social providers disabled. The app has no social, 2FA, or password-recovery interface. Signup confirmation uses Supabase's email confirmation setting. The hosted project's minimum password length is set to 12 characters, matching application validation.

### Signup email delivery

The owner chose immediate email/password signup without email ownership verification. Email confirmation is disabled in the hosted project and in `supabase/config.toml`. Custom SMTP is off and is not required for the current signup flow.

If email confirmation is enabled later, first connect a production sender in **Authentication → Emails → SMTP Settings** using its host, port, username, password and verified sender address. Enter credentials directly in Supabase; do not put them in frontend environment variables or source. Supabase's default sender only delivers to organization team members and cannot support general public confirmation emails. See https://supabase.com/docs/guides/auth/auth-smtp. The app handles both confirmation-required and immediate-signup responses.

The Edge runtime provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. The migrations generate a dedicated AES-256-GCM encryption key in the service-only `app_secrets` table. User API keys are encrypted before storage in `api_keys`; both tables reject direct browser access. Preserve the encryption key when backing up or restoring encrypted API keys. Do not rotate it without re-encrypting existing keys.

The `folio-daily-maintenance` pg_cron job runs at **00:15 UTC**. It processes due monthly recurring transactions, evaluates budget alerts, announces monthly reports, and removes notifications older than 30 days. Account-local maintenance also runs when the user opens the app. A separate `folio-daily-close` job runs at **15:59 UTC / 11:59 PM Malaysia time**. It refreshes FX and each active holding once, then saves an immutable per-account price/FX close. This automatic refresh was explicitly requested; daytime refresh remains manual. Provider quotas still apply. Failed requests retain cached prices (purchase-cost fallback when unavailable), record errors, and create Notifications.

## Vercel deployment

Import this folder as a Next.js project, choose Node.js 24, and set the two public Supabase environment variables for Production and Preview. Configuration is in `vercel.json`:

- Install: `npm ci`
- Build: `npm run build`
- Framework: Next.js
- Output: default Next.js output; do not use a static export.

Deploy after environment changes. Backend changes are deployed separately with `supabase functions deploy finance-api`. Database changes belong in a new migration. Source uploads should exclude `.env.local`, `node_modules`, `.next` and TypeScript build caches.

## Connections

Each account configures its own providers in Settings. Keys are masked, revealable by the owner, and tested before saving.

- **Alpha Vantage:** stock symbol/company search and quotes. Free-plan quotas and quote freshness depend on the provider. The app identifies quota errors, preserves cached prices, and exposes a retry action.
- **PkmnPrices:** official `@pkmnprices/sdk` 4.1.0 runs only inside Supabase Edge Functions. Search by card name, printed number/total (`006/197`), direct `id:123`, and optional set-name filter. Results include real images, set/number, rarity and TCGPlayer USD prices. Choose the exact condition/printing; each has a stable separate identity. USD prices convert to the selected base currency for valuations. Keys are created on https://www.pkmnprices.com/dashboard, verified with a real one-result API call, then encrypted per user. The configured owner account uses the free plan; no subscription was purchased.
- **PkmnPrices limits/history:** Free has 500 credits/day, 60 requests/minute, English cards and USD prices. Provider history requires Pro or higher. The app never upgrades or invents history. It supports explicit 7/30/90/365-day history requests and exact condition/variant matching. Current prices use TCGPlayer `market_price`; provider historical points use daily `avg`, clearly labelled separately from collection values and Malaysia closes. Daily changes use an exact previous provider day where available, otherwise a matching previous Malaysia saved close; unavailable comparisons remain unavailable.
- **Gold API:** https://gold-api.com/docs offers free, keyless XAU prices. No unused gold-key field is presented. Gold purchases and sales use **grams and price per gram**. Market quotes and existing database entries retain troy-ounce units internally; 1 troy ounce is 31.1034768 grams, and conversion is automatic.
- **ExchangeRate-API:** USD-based currency conversion, cached per account. Rates are refreshed when missing/over a day old or manually in Settings. The interface identifies old rate sets.

Gold daily movement uses a saved price approximately 24 hours earlier when available. Pokémon uses exact dated, matching-provider comparisons described above. The app shows that this reference is unavailable until it exists, rather than substituting a different-period movement.

## Accounting

**Cash = income − expenses.** This is the owner's explicit rule. Asset purchases and sales do not change cash. **Net assets = cash + current stock value + current gold value + current Pokémon value.** A user who wants sale proceeds represented in cash records a separate income entry.

Purchases of the same asset combine into a holding. Average-cost accounting determines the remaining basis and each sale's realized gain. Gold purchases remain separate ledger lots while sales use average cost. Original amounts and currencies remain in transaction history. Cross-currency trade prices are normalized into the holding's pricing currency using the rate set available when the trade is recorded. That conversion is preserved; later FX refreshes do not rewrite realized gains. Editing a trade's amount or currency records a new conversion using the then-current rates.

The database serializes account ledger writes and rejects overselling, including when a past purchase is edited/deleted or a CSV batch is removed. Same-date activity uses an immutable sequence. Future finance entries are rejected against the account's time zone; future recurring schedules are allowed.

Current valuations use the last successful quote and the selected base currency. Missing quotes/rates produce an unavailable total instead of a fabricated zero. A quote older than 24 hours is marked stale. Historical charts reconstruct balances from each entry’s transaction date, with daily points and carried balances in the selected range. Each investment day uses its immutable daily closing quotes and captured FX. Before the first saved market observation, weighted purchase cost is used. Missing closing days carry the last known price. Legacy dates without captured FX use the available saved rate set; no historical FX is invented. The first-ever entry starts with a zero opening point; later date windows retain carried opening balances. Today uses live cached quotes until its closing record exists. Later refreshes never replace a saved daily close. Backdated entries change dated quantities, not frozen prices. Reports select activity and holdings through the chosen date, then value those holdings with the latest saved quotes; that methodology is visible in preview and PDF.

## CSV and deletion

Cash, stocks, Pokémon and gold support local CSV parsing, column mapping, row preview and validation. Nothing is saved until confirmation. Imports are atomic, limited to 2,000 rows / 2 MB, and use a request ID so retries cannot duplicate records. Stock quantities must be mapped; Pokémon quantity defaults to one. Gold accepts quantity or amount invested plus unit price. Dates use `YYYY-MM-DD`.

Each import is listed with a bulk-delete action and confirmation. A batch that supports later sales cannot be removed until the dependent sales are corrected. The app does not use toasts, undo windows, or manual notification deletion.

Account deletion requires the exact phrase `DELETE MY ACCOUNT` and the current password. The authenticated backend verifies the password and deletes the Supabase account; finance data and API keys cascade with it. Normal logout uses `scope: local` and leaves other devices signed in.

## Structure

- `app/`: Next.js page, layout, theme styles and authenticated API proxy routes.
- `components/`: dashboard, charts, reports, CSV import and reusable account/entry forms.
- `lib/`: typed models, accounting, report calculations, PDF generation, CSV validation and public Supabase client.
- `supabase/migrations/`: versioned schema, RLS, constraints, encrypted-key setup and scheduled maintenance.
- `supabase/functions/finance-api/`: server-side auth, key validation/encryption, market integrations and snapshots.
- `tests/`: accounting/report/import unit tests and rollback-only database integration checks.

No demo data is inserted. Tests use isolated in-memory fixtures or rollback-only database fixtures.

## Form controls and live suggestions

Dropdowns use shared custom controls with keyboard navigation and theme-aware menus. Category inputs filter existing categories and accept new names. Stock and Pokémon searches start automatically after a 400ms pause with at least two characters; there is no Search button. Cancelled or older requests cannot replace current suggestions. A connected provider key is still required in Settings. The phone topbar Folio logo returns to Overview.

Gold purchase cost is grams × price purchased per gram. Current value uses grams × (latest price per troy ounce ÷ 31.1034768), converted into the base currency. CSV import remains compatible with its existing ounce-based quantity/unit-price columns and is accessible at the bottom of each ledger page, above import history.

Chart dates use the entered transaction date, never creation/snapshot timestamps. Cash-flow charts show dated income/expenses; net worth and investment charts show cumulative positions. All-time charts retain transaction dates and monthly carry-forward anchors; day/week/month/quarter/year use calendar-day windows. Backdated inserts, edits and deletions update chart history automatically.

## Daily closing setup and recovery

The live database has the daily-close schedule and signing key configured. `daily_closes` has owner-only SELECT access; browsers cannot create, edit or delete closing records. Account deletion cascades to closes. The `daily-close` Edge Function disables gateway JWT verification because it verifies an expiring HMAC signature itself. The database scheduler signs the account ID, date, issue timestamp and health-mode flag. Signatures expire after five minutes and cannot authorize another account/day. The reusable signing key stays in service-only `app_secrets`; it never enters pg_net's managed request queue or frontend environment variables.

For a new Supabase project, apply migrations, deploy both functions, then set `app_secrets.daily_close_url` to that project's Supabase URL using the SQL editor. The migrations generate the separate daily signing key automatically. Keep `verify_jwt = false` only for `daily-close`, and keep `finance-api` JWT verification enabled. Never expose either app secret to the browser.

Verify without fetching market data or closing a day early:

```sql
select public.queue_daily_close(true);
-- Inspect returned IDs in net._http_response: status_code must be 200.
select jobname, schedule, active from cron.job where jobname = 'folio-daily-close';
```

The scheduler starts fetching at 23:59 MYT. `cutoff_at` identifies the intended day end; `closed_at` and each quote's provider/fetch timestamps record actual completion/freshness. Market providers may be delayed or rate-limited; these are latest available observations, not guaranteed exchange ticks at precisely 23:59. A failed provider still produces a close from cached quotes when available. Unexpected worker/database failures are logged/notified; a missed close carries the previous saved price. Health checks do not exercise paid/provider quotas. First actual scheduled capture begins at the next 23:59 MYT run.


## PkmnPrices implementation and migration

`20261104005004_folio_pkmnprices_provider.sql` preserves all financial entries and adds owner-readable mappings/history plus service-only request caches/cooldowns. Old Pokémon provider keys are retained encrypted under `pokemontcg_legacy`; they are never sent to PkmnPrices. Active keys use provider `pkmnprices`. No PokémonTCG.io network endpoint remains in the integration. Existing card symbols, quantities, purchases, sales, recorded FX conversions and cost basis are unchanged. An unambiguous legacy name/set/number can link automatically only when exactly one Near Mint printing exists; otherwise **Link card** lets the owner select the exact card/condition/printing without rewriting trades or frozen daily closes. New buys of a linked card reuse the existing symbol so weighted averages combine correctly. Unmatched holdings retain their last known quotes.

Server-side per-user/key-fingerprint caches last 15 minutes for searches/card details, 24 hours for sets/history. Search fetches at most five cards and their details, never an unbounded catalog. SDK retries are disabled; rate-limit errors set a server cooldown using Retry-After, while exhausted daily credits block until 00:00 UTC. Keys stay out of cache payloads, URLs and logs. Nightly closing refreshes bypass the short current-card cache but respect provider cooldowns. Each successful key validation costs one provider credit; search credit cost depends on returned items. Cached data is cleaned daily. Provider history plan restrictions are cached rather than repeatedly retried.

No new Vercel environment variable or shared key is needed: each user connects their own PkmnPrices key in Settings. The real owner credential was entered through Folio's masked form and is encrypted in Supabase. Deployment source contains no provider key. The official schema/reference are https://www.pkmnprices.com/openapi.json and https://www.pkmnprices.com/docs/sdks.


## Interface motion

`components/motion.tsx` provides the startup logo reveal and reusable `TaskFeedback` / `useSubmissionMotion` flow. Call `begin` at submission, `reset` on error, and `succeed` only after the real save resolves. The existing form remains mounted while feedback is visible. `app/motion.css` contains the light surface/navigation refinement, brief stagger, orbit-to-check animation and reduced-motion states. No new environment variables, database changes or backend deployment are required for this UI release.


The startup sequence now measures the actual navigation mark for the center-to-corner logo flight, unfolds the navigation, then reveals net assets and staggered cards. It runs once per app load, waits for real account data, and completes safely on resize, hidden documents or motion-preference changes. Reduced motion bypasses travel. Routine navigation retains the short float only.


`MotionMain` observes cards once per page and reveals them on viewport entry over 900ms. `useChartEntrance` starts the shared line/donut chart only when its card appears; animations last 1,200ms/1,100ms. Focus and reduced motion bypass waiting states. These effects use IntersectionObserver and CSS; there are no scrolling event handlers, dependencies, schema changes or new environment variables.


Cash Flow's Income & expenses graph shows monthly running totals, not individual daily amounts. Entries before the selected range are included when they belong to the displayed month; monthly totals carry across quiet days and reset at month boundaries. The client reconstructs them directly from existing entries, so no database migration or backend redeployment is needed.
## Requested Pokémon references

The purchase picker includes regular English Astral Radiance and Prismatic Evolutions Elite Trainer Boxes, an English Pitch Black 36-pack booster box, and ungraded Japanese Mewtwo & Mew-GX SM12a 052/173. `lib/pokemon-catalog.ts` records their public source, USD valuation, image and checked time (5 November 2026). These four entries are **fixed reference prices**, not a live API feed. PkmnPrices sealed endpoints require a paid plan; Japanese coverage requires Pro+. No paid plan has been enabled.

Selecting a reference never creates a financial entry. The user supplies purchase quantity, cost and date. Authenticated server endpoints save reference valuations under the current user's existing quote ownership rules. Reloading retains the original checked time, does not create market-history observations and leaves daily movement unavailable. Existing holdings, API card identities and purchase costs stay unchanged. Update reference amounts and checked dates only after verifying their sources, then run `npm run sync:finance` before deploying both Edge Functions and the frontend.


## Holdings sorting

Stocks, Pokémon and Gold include a custom Sort by control beside Your holdings. Each page keeps its selected order while navigating within the current session. Options cover current unit price, total value, name, first-added date, quantity and unrealized gain/loss, in both directions. Monetary comparisons use the selected base currency; unavailable prices or exchange rates sort last. Date added uses the earliest saved buy timestamp, separate from the transaction date. Sorting does not modify transactions or cost basis.
