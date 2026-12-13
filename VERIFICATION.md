# Verification record

Updated: November 4, 2026 (Asia/Kuala_Lumpur).

## Production deployment

- URL: https://folio-finance-zikang.vercel.app
- Target: Production; status: READY.
- Deployment: `dpl_89jRsmFazhnTsarMWk83V6M3SiMe`.
- Framework/runtime: Next.js, Node.js 24; latest production build is READY (November 4).
- Live browser verification reached Folio's email/password login directly, without Vercel's extra production gate.
- Unauthenticated `GET /api/keys` returned HTTP 401 with `Sign in to continue.`
- No error/fatal logs matched the initial production deployment scan. No external log drains are configured; monitoring currently uses the platform's logs.

## Passed

- Frontend TypeScript check, including generated Next.js route types.
- Supabase Edge Function TypeScript check.
- Production Next.js build.
- 43 unit tests covering average cost, fractional quantities, same-day sequencing, recorded FX basis, cash-only accounting, missing valuation inputs, report periods and totals, CSV mapping and oversells, and live-search debouncing, cancellation, caching and stale response protection.
- 15 rollback-only checks on the provisioned Supabase project: RLS reads, cross-account insert rejection, private-key table access, atomic invalid import rollback, idempotent import retry, overselling, recorded currency conversion, 80%/100% cross-currency budget alerts, monthly recurring idempotence and month-end clamping, time-zone-aware today, and rejection of future entries. Fixture accounts/records were rolled back.
- Actual authenticated Gold API refresh through the deployed Edge Function, with a saved timestamp and cached quote.
- Desktop (1280px) and phone (375px) layout checks; light/dark screens; empty states; key connection status; navigation; delete-account confirmation. No demo finance records were inserted.
- PDF generation from an in-memory test fixture, rendering every page, and checking pagination, charts, typography and page boundaries. The fixture was never saved to an account.
- Original UI detector: no findings. The November 4 refinement scan reports type/radius documentation advisories in the shared stylesheet; the new menu radius and picker styling are recorded in DESIGN.md. Existing unrelated tokens were preserved.
- Final visual verdict: all eight requested corrections scored resolved (control contrast, empty-history action/copy, number alignment, settings labels, theme-transition input, mobile navigation state, delete confirmation autofill, development indicator). This verdict covers those corrections.
- Final production build after removing the temporary visual-test route and correcting PDF section pagination. Only the main app and four authenticated API routes ship.
- The owner approved public production access. Vercel's saved project configuration now protects Preview deployments only; Folio authentication and database RLS still protect each user's records.
- Supabase's remote Auth Site URL and the three production/local redirect URLs have been saved and verified in the project dashboard.
- Remote authentication has email enabled, social/anonymous sign-in disabled, and a saved 12-character minimum password length matching the application.
- The owner explicitly approved immediate email/password signup. The saved Confirm email setting is off; the public Auth settings endpoint independently reports `mailer_autoconfirm: true`, `disable_signup: false` and email enabled. Local Supabase configuration matches. No test account or finance records were created for this setting change.

## Verification boundaries

- Alpha Vantage live searches/quotes require each user's own provider key. PkmnPrices has a real validated owner key; its current pricing is exercised live. Paid historical responses are tested with controlled schema-shaped inputs because the authorized owner account uses Free.
- The account deletion endpoint and cascading schema are implemented. The integration test that deletes a transaction-scoped fixture account requires a native database confirmation and has not executed. No real account was deleted.

## Expected database advisory findings

The server-only key, encryption-secret, rate-limit, instrument and quote-history tables intentionally have RLS enabled with no client policies; browser roles also lack direct table privileges. The authenticated `maintain_account` security-definer routine is intentional and checks that its target is the caller's own account. Optional leaked-password protection remains a project Auth setting, described at https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection.

The full rollback-only test script is `tests/sql/database-integrity.sql`. Build/test commands and deployment setup are in README.md.

## November 4 interface refinement

- Replaced visible native selects with shared custom controls across entry, recurring, budget, currency, import, filter and report controls. Category suggestions support custom values.
- Stock/card matching searches automatically after 400ms for at least two characters, cancels superseded requests and ignores stale results; successful queries are cached for five minutes.
- Keyboard selection and Escape behavior were exercised in native dialogs. Light/dark mobile and desktop controls were inspected without saving finance entries. The signed-in test account has no Alpha Vantage key, so the real automatic request returned the expected connection message; search success/race behavior is covered with controlled test responses.
- Mobile Folio logo links to Overview; navigation was checked from Cash flow.
- jsPDF updated to 4.2.1 after dependency audit; install reports zero vulnerabilities, and the existing seven-page report fixture generates successfully.

## Gold grams and import placement

Gold forms use grams and purchase/sale price per gram; internal ounce records and live quote units are preserved. Conversion regression tests cover purchase cost and current valuation, plus invalid inputs. CSV import actions are below main content on Cash flow, Stocks, Gold and Pokémon.

## Entry-date chart correction

Charts, dashboard sparklines and report/PDF history reconstruct from transaction dates instead of snapshot creation time. Regression tests cover backdated records, day/week/month/year bounds, opening balances, purchases/sales, edits/deletions, future exclusion and missing quotes. A local-only isolated fixture confirmed November 2 appears on November 2 in weekly and monthly charts; no fixture was stored in an account or included in the deployment. This initial correction used latest-price revaluation. It is superseded by the daily closing-price behavior below.


## Daily closing prices and zero baseline

- 32 finance, date, timezone, graph, CSV and search tests pass. New cases cover zero opening on the first day/all-time, later carried balances, 23:59 Malaysia = 15:59 UTC, purchase-cost fallback, weighted average and partial sales, frozen prices/FX after later refreshes, and effective-date backdated additions.
- Both Edge functions pass strict type checking. `finance-api` version 5 retains JWT verification; `daily-close` version 2 verifies private HMAC signatures. Browser requests without signatures and expired signatures return HTTP 401.
- `folio-daily-close` is active at `59 15 * * *`. Authenticated scheduler health requests returned HTTP 200 for both accounts. These checks consumed no market-provider quota and did not close today early. The actual nightly provider capture begins at the next scheduled 23:59 MYT.
- Owner-isolation queries as each of the two authenticated account identities showed one own closing row and zero rows from the other account. Browser roles cannot insert/update/delete closes, read app secrets, or execute the scheduler routine. Supabase's managed pg_net queue ACL permits database-role reads, so requests contain only five-minute, account/day-scoped signatures; no reusable secret is placed in it. Private provider keys remain encrypted and unchanged.
- Existing past quote-history observations were recovered into two closing records without deleting entries/quotes. Legacy closes explicitly identify missing historical FX. Daily quotes/FX are immutable; editing a backdated trade recalculates quantities using the captured prices.
- The local-only chart fixture rendered a zero start, purchase cost, two distinct daily closes, and a new live quote. Changing the live quote retained earlier closing values; weekly view included every day. The fixture was removed before the production build and was never saved to any account.
- The post-migration security advisor returned only the existing, intentional private-table notices and pre-existing maintenance/password warnings. No new daily-close table or scheduler advisory was reported.

Final production deployment `dpl_4SpTveyCt1UQWVpkEQLz9LLSKYRy` is READY. The live signed-in Gold chart was inspected on desktop and a 375px phone: zero start, correct effective dates, saved-price transition, live endpoint, and closing-time explanation. The original All range preference was retained. Updated source archive includes both migrations and both Edge functions; temporary review fixtures are excluded.


## PkmnPrices replacement

- Official docs, OpenAPI schema and SDK instructions read; official SDK version 4.1.0 installed and pinned. npm audit reports zero vulnerabilities.
- Migration 20261104005004 applied to the existing Folio project; no duplicate project, no trade deletion or rewriting. No Pokémon trades existed at migration time. Legacy encrypted keys are retained under a retired provider ID.
- 39 unit tests cover existing accounting/import/chart behavior plus TCGPlayer-only USD filtering, separate conditions, name/number/code filtering, exact previous-day comparisons, legacy identity validation, and weighted averages/partial sale/base-currency calculations using new provider symbols.
- A free PkmnPrices account/key was created after the owner completed sign-in. No subscription/upgrade purchased. The real key passed a server-side authenticated one-result API request, and Settings showed Connected · key encrypted. No raw credential was put in a file, tool output or repository.
- Production search returned real Charizard card images, set names, numbers, rarity, conditions/printings and TCGPlayer USD prices. A 006/197 query returned Surskit from SV03: Obsidian Flames, confirming actual number/total filtering rather than sample documentation data.
- RLS enabled on all four new tables. Browser roles cannot write mappings/history, read request cache/cooldowns, or directly read API keys. Mapping/history reads are restricted to auth.uid(). Service-only cache/cooldown tables intentionally have no browser policies; advisor findings are informational, with only pre-existing maintenance/password warnings.
- Provider history is plan-aware. The Free account cannot verify paid history availability; no history points are fabricated. Portfolio history continues using immutable Malaysia daily closes and purchase-cost fallback.

- Final PkmnPrices release: `dpl_89jRsmFazhnTsarMWk83V6M3SiMe` READY; finance-api v9 and daily-close v6 ACTIVE. A real manual selected-card refresh persisted TCGPlayer USD 12.44, Near Mint / Holofoil, provider update timestamp, image/name metadata and a `plan_restricted` history status. The UI displayed MYR 50.72 using the saved current FX rate and confirmed the actual free-plan restriction inline.
- Live set search returned Base Set among real set matches; set-filtered card number 4 returned Charizard #004/102. No purchase or sale was saved during verification. PostgreSQL confirmed zero Pokémon trade entries after the real searches/quote refresh.
- Mapping RLS as the configured owner exposed 43 own mappings and zero other-account mappings; the other account saw zero mappings. Current price data is cached, and API keys remain inaccessible through browser table roles. Nightly closing health calls returned HTTP 200 for both accounts after the provider replacement.

- Desktop and 375px phone verification confirmed real images, readable search results, condition/printing selection, MYR equivalents, reachable quantity/price/date/currency fields and cancellation without creating trades. Selecting Reverse Holofoil showed the distinct USD 38.62 / MYR 157.45 price. The latest-price response ignores a superseded card selection. The final source contains no old PokémonTCG.io API endpoint.


Daily summary refinement: 43 tests and production build pass. Four new financial tests cover weighted daily percentages, mixed currencies, current remaining units, sold-out positions, empty portfolios, zero and negative movement, missing FX, missing comparisons and stale quotes. Top asset-page summaries replace realized P/L with today's P/L and place unrealized P/L next. Cash-flow summaries, sale history and report accounting remain available.

Live verification confirmed the new metric order on Gold, Stocks and Pokémon. Gold displayed a positive daily gain and percentage matching its holding-row daily movement, followed by unrealized P/L. Existing sales history remains accessible.


## Reference-inspired light theme and submission motion

The supplied recording was inspected as timestamped frames. Its cool grey canvas, white cards/navigation, lavender active state and circle-to-wordmark intro were adapted without moving Folio’s existing content. Local desktop and 375px phone checks covered light/dark surfaces, actual entry form fields, startup completion, quick stagger values (0–280ms) and the reusable loading/success display. An isolated local-only review exercised successful completion and failed-submission draft retention; it performed no financial writes and was removed before build/deployment. Pending close is disabled, success waits for persistence, and reduced-motion CSS retains a static checkmark.

Release checks: 43 unit tests pass, frontend type checking and strict Edge type checking pass, and the optimized Next.js production build succeeds. Build routes contain only the existing app/API routes; the temporary motion review page is excluded. No financial test entries were saved.

Production deployment `dpl_CuxfQW3vSdJRceH2eG19yTmn5Jd3` is READY on the existing Folio URL. The signed-in desktop dashboard shows the new light canvas, white surfaces and lavender navigation. Collapsed navigation and the 375px mobile Gold purchase dialog were exercised; the form was cancelled, no trades were created, and the Folio logo returned to Overview. Production browser warning/error capture and the post-release Vercel runtime error scan were empty. Live screenshot proofs are packaged alongside the source. Backend functions, schema, keys, data and finance calculations were not changed by this release.


## Connected logo and navigation entrance

Replaced the centered-logo fade with one shared-element sequence: center mark/wordmark, measured logo flight, sidebar/topbar/mobile navigation expansion, total net assets, then saved-order floating cards. Desktop frame capture confirmed identical landing rectangles (38×38 at x22/y45) for the flying and real sidebar mark. Phone capture confirmed the 30px logo target and intact responsive layout. Light/dark completion and resizing mid-flight were exercised; resizing removed the overlay and restored interaction. Count-up begins only after content is revealed. No finance data was written, no review route was added, and no backend/schema/credential changes were needed.

Connected-entrance release checks: all 43 tests and the optimized production build pass. Browser error/warning capture is empty. Reduced-motion behavior was source-reviewed; the operating system motion preference was not changed during QA.

Production connected-entrance deployment `dpl_FRtTQ9jVWMsu6w5DGEdLbehikaqy` is READY on the existing Folio URL. Live browser checks observed intro, docking, shell, content and done phases; the flying and sidebar logo marks aligned at x22/y45, 38×38. At completion, the overlay count was zero. A real 55-frame capture recorded the approximately four-second entrance; the GIF preview is outside the application source. No mock data or animation test route was deployed.

Final polished release `dpl_4tpDzLwtAsGTMK8M86EPUqQwod6v` is READY. Removed the visible loading caption to keep the logo centered and visually focused; the accessible loading status remains. Production re-capture observed all five phases in 54 frames, confirmed no visible caption, and recorded no browser errors or warnings. The final build passes. The preview GIF and source archive have been refreshed for this release.


## Longer card motion and scrolling reveals

Cards now float for 900ms and settle gently, revealing once per viewport entry. Desktop DOM checks showed initially visible history/allocation cards settled while all lower cards remained pending. Scrolling revealed the remaining cards with capped 0/65/130/195ms delays. On a 375px phone, the allocation SVG count was zero before scrolling and one after its card appeared; the ring finished drawing with the existing real values. Gold navigation created a new observer, revealed its header/history and left lower holdings/history cards pending. Native screenshots verified the fixed mobile navigation. Renderer screenshots omit fixed desktop surfaces while scrolled, so desktop navigation was also checked using its unchanged fixed DOM rectangle. No finance entries were saved.

Shared line charts and sparklines draw over 1,200ms, and allocation rings over 1,100ms. Chart mounting waits for card reveal, so the draw is visible after the logo intro. Keyboard focus forces a waiting card visible. Reduced-motion and unsupported-observer fallbacks were source-reviewed; no operating-system preference was changed.

Longer-motion release checks: frontend type checking, all 43 unit tests and the optimized production build pass. No temporary route, new dependency, environment variable, backend deployment or database migration is included.

Final scroll-motion deployment `dpl_HtWNqU75jcrm8BZijiojZb2BvbGQ` is READY. The initial new browser tab encountered a transient network timeout; a normal navigation from the working preview tab resolved it. The public site also returned HTTP 200. Live 375px verification showed allocation pending with zero SVGs before scrolling, then settled with one SVG after scrolling. A real 24-frame capture shows the card floating and ring drawing. Production browser warning/error capture was empty. Keyboard focus on local offscreen trade-history controls revealed their containing cards immediately without activating an action. No financial entries were created, edited or deleted.


## Month-to-date cash-flow history

Changed income/expense history from daily amounts to per-month cumulative totals, with stepAfter curves so amounts remain flat between transaction dates. Four new regression tests cover carry-forward through month-end, additional income/expenses, month/year resets, earlier entries outside narrow windows, all six ranges, multiple currencies, excluded investment trades, sparse all-time ranges, backdated edits/deletions and future-entry exclusion. All 47 tests pass; existing lifetime cash, asset history and report period totals continue to pass.

A local-only chart fixture visually confirmed MYR 1,200 on November 2 remained flat through November 5, and MYR 80 expenses on November 3 also carried forward. Desktop and 375px phone views were inspected, with no console warnings/errors. The screenshot labels the example as verification-only, no account data was read or saved, and the fixture route was removed before the production build.

Monthly-totals release checks: all 47 unit tests and the optimized Next.js production build pass. Build routes contain only the existing root and API routes; the visual fixture was excluded. No persistent financial records, schema, API keys or backend functions were changed.

Monthly-totals deployment `dpl_4ASJYX1UkgDp58TwayG5hepZDZe3` is READY on the existing Folio URL. The signed-in production Cash Flow page loaded normally, preserved its saved All range, and showed the existing empty ledger with no test records. Browser warnings/errors were empty. Calculated carry-forward values were verified with regression tests and the explicitly labelled local-only visual example rather than by creating account transactions.


## Streamlined Overview header

Removed the visible Overview heading/subtitle/action row and moved Customize into the existing top icon toolbar. Local desktop checks confirmed zero visible heading rows and one toolbar customization button. The icon opened Settings with Dashboard layout controls still present, and the Folio logo returned to Overview. At 320px, the brand and all four 44px toolbar actions fit with a visible gap. Screen-reader heading semantics are retained through the existing sr-only utility. No financial logic, data or saved preferences were changed.

Overview-header deployment `dpl_EkCn4MUCyya3dd8W6WccN2dBAXkh` is READY. Production checks confirmed zero page-heading rows on Overview, zero occurrences of the old visible title, and one Customize dashboard button in the top toolbar. Browser warning/error capture was empty. The optimized production build passes. Finance tests were not repeated for this presentation-only change; the existing 47-test financial suite remains unchanged.


## Monthly Cash Flow and total budget

- Current-month net cash starts from zero; prior months are reconstructed from persistent transaction records and appear in expandable summaries with income, expenses and net totals. Backdated edits and deletions update their original month. The current-month table starts with the 20 most recently saved entries, ordered by creation time and ledger sequence, and expands in groups of 20.
- Income/expense percentages use an animated pie chart. Table rows and expanded month details retain motion and honor reduced-motion preferences. Investment charts, lifetime portfolio accounting, recurring forms and other page layouts retain their existing behavior.
- Budget editing now saves one total atomically under existing owner RLS. Existing category limits are shown as one combined amount until their owner saves a total. The total includes every expense category in progress, reports and threshold alerts. No existing transactions or user budget values were rewritten during release.
- All 62 tests pass, including the October 120 net / 1,200 income / 1,080 expenses example, year boundaries, empty months, backdated entries, decimal arithmetic, FX, report accounting, the initial 20-row render and collapsed archive details. Frontend type checking and the optimized Next.js production build (webpack) pass.
- Local browser QA was unavailable: this execution environment rejects opening a local preview server with EPERM. The animated chart and interactive expansion were source-reviewed; initial row limits and closed archives were verified through server-rendered component tests.
- Budget migration 20261207160425 was applied to the existing Folio database. Verification confirms anonymous users cannot call the setter, authenticated users can, the setter uses SECURITY INVOKER (RLS remains active), and total-budget alerts include all expense categories.

Production deployment dpl_F2QTGJsDSbRkadmskGpRTdkNwHMp was released to https://folio-finance-zikang.vercel.app. Signed-in browser verification confirmed the monthly zero balance, percentage pie, current-month date bounds, lower Previous months section and budget dialog containing only Amount and Currency. The dialog was cancelled without saving. Browser warning/error capture was empty. The signed-in account has no cash transactions, so nonempty archives, history expansion and backdated ordering were covered by the component and calculation tests; no mock financial records were inserted.


## Dimensional Cash Flow charts

The Cash Flow page now contains two animated pie charts: income versus expenses, and Expenses overview by category. The charts use SVG elliptical faces, shaded front edges, gradients and a ground shadow for depth; the same slice angles represent the original proportions. Each expense category has its converted amount and percentage in the legend, and the overview includes total expenses. Both charts use the current month, stack on narrow screens and retain the existing reveal/reduced-motion behavior. No budget, transaction, archive, investment or database logic was changed for this follow-up.

All 64 tests, frontend type checking and the optimized production build pass. Added checks cover category aggregation/percentages with FX and decimal values, exclusion of income/investments, and rendered category amounts and percentages without invented empty-state categories. No test financial records were saved.

Deployment dpl_9exjKQ3Q2T4DZQASdiThxJFSWHcJ is READY on the existing Folio production domains. Signed-in browser verification confirmed both monthly chart cards, 3D-style front edges/gradients/shadows, separate empty-state labels, and the expense-total display. Both SVGs report the cash-pie-rise animation and mounted gradients. Browser warning/error capture was empty. This account has no cash entries; populated category amounts/percentages were verified through calculation and component tests, without creating financial records.


## Clean Cash Flow rings, matching cards and tooltips

Replaced the extruded discs with circular doughnut charts, rounded visual spacing, central summaries and an animated ring reveal. The two chart panels stretch to the same grid-row height, including when the category list is longer. Category names use a dedicated no-wrap text span with normal word/letter spacing; unusually long names truncate rather than split inside words, with the complete name retained in the title.

Each populated segment now has a pointer-hover and keyboard-focus tooltip showing its category, full amount in the selected currency, and share of the chart total. Touch/click can also select a segment; Escape clears the tooltip. Expense grouping, monthly periods, budgets, transaction history and other pages retain their existing behavior.

All 64 tests and the optimized production build pass; frontend type checking passes after the final hover-state adjustment. Local populated browser preview was unavailable because local server binding is restricted and the browser disallows file URLs. No sample transactions were saved to an account or bundled into production.

Deployment dpl_2hR7mnd2PzXPLGMpqiKwMp9d4f2M is READY on the existing Folio domains. Signed-in browser inspection confirmed the circular ring design and equal panel rectangles: 512.5px high and 473.5px wide for both cards, with no page overflow. Visible legend names have white-space: nowrap and word-break: normal. Browser warning/error capture was empty. The viewport override did not change this browser's actual 1280px width, so no mobile-browser verification is claimed. The signed-in account has no cash entries; live populated tooltips could not be exercised without creating financial records.


## Monthly Cash Flow on Overview

The Overview Cash Flow widget now consumes the same current-month CashMonth result and calendar day as the Cash Flow page. Its headline, income, expenses and net line all use that result. Its mini chart uses only current-month cash entries, an explicit first-of-month start and the current-day end, so prior balances do not carry into the widget. The widget displays its month and identifies its value as Monthly net cash. Other asset cards, allocation, overall asset history and total net assets keep their existing accounting.

All 67 tests, frontend type checking and the optimized production build pass. New component regressions verify 120 monthly cash instead of a 15,120 lifetime balance, the new-month zero/empty trend despite missing prior-month FX, and unavailable current-month FX without falling back to lifetime cash. No financial records or database schema were changed.

Deployment dpl_EmLGphqbtPCTdYQYP6zdqfbf8Yee was published to the existing Folio domains. Signed-in browser inspection on Overview confirmed Monthly net cash · December 2026 and matching monthly income/expenses/net details. Browser warning/error capture was empty. No test entries were saved.


## Automatic notification imports — December 9, 2026

Added a POST /api/auto-import receiver, per-source TNG/RYT device connections in Settings, and an Automatic imports review inbox on Cash Flow. Keys are generated for the signed-in owner, displayed once, stored only as SHA-256 hashes, source-bound, expiring and revocable. The receiver derives the owner from the key and never accepts a caller-selected account. It uses the existing public Supabase client with a credential-checking RPC; no service-role key or provider key is exposed or added.

Conservative local rules extract completed payments, currency, amount, merchant and a suggested category. OTP/login alerts, unsuccessful payments, promotions, transfers and top-ups are ignored. Uncertain payments, credits/refunds and possible recent duplicates wait for review. Exact retries are idempotent across connections; event IDs or original notification timestamps should remain stable during retries. Dates use the notification receipt timestamp in Malaysia, not an inferred date in free text. Dry runs do not create an import event or transaction. Per-connection and per-owner rate limits apply.

Pending items are fetched separately from recent processed imports, oldest first, and expand in groups of 20. At the 1,000-pending-item fetch boundary, the UI explains that reviewing these exposes newer items. This prevents processed arrivals from hiding old pending items. Auto-saved entries use normal cash-entry accounting, so current-month totals, newest-added ordering and month archives continue to work.

Migration 20261209100454_folio_notification_auto_import was applied. The rollback-only tests/sql/auto-import.sql integration checks passed under actual anonymous/authenticated roles: key authentication and source restrictions, no client access to credential hashes, dry-run isolation, one-entry retry behavior, possible-duplicate review, cross-owner read/manage/review rejection, idempotent approval, dismissal, revocation and rate limits. Both fixture accounts and all their records were rolled back; fixture_users_remaining was zero. New tables have owner-read RLS and no direct client write privileges. The advisor flags intentionally exposed SECURITY DEFINER RPCs: the receiver validates a scoped device key and the management/review RPCs enforce auth.uid() ownership. Existing private-table and password-protection advisories remain unchanged.

All 75 unit tests pass. Frontend TypeScript, the optimized Next.js production build and Edge TypeScript checks pass. Next.js was patched to 16.4.6 and the transitive DOMPurify dependency to its fixed release after verified dependency advisories; npm audit reports zero vulnerabilities. No actual user connection, imported payment or bank notification was created for testing. Phone-side Shortcuts automation and real TNG/RYT notification formats still require setup and testing on the user's iPhone; receiving support alone does not grant notification access.

Production deployment dpl_Dd5VY6H3j437VmNbN959pZco89rK is READY on both existing Folio domains. Signed-in browser QA confirmed the Automatic cash imports settings, both payment-app choices, the expanded Shortcut guide with the live receiving URL, and the loaded empty review inbox with its Settings links. No connection or financial record was created. Browser warnings/errors were empty, and the initial deployment runtime scan returned no error/fatal records. A live unauthenticated POST to the receiver returned HTTP 401 with the expected key requirement. Real-phone notification capture and populated review UI remain outside this verification.


## Transfer recipient policy — December 10, 2026 (MYT)

Completed outgoing transfers to other recipients now count as spending. The receiver compares the extracted recipient with the credential owner's saved auto_import_own_name preference, ignoring case and extra spaces. Exact own-name payments/transfers are ignored without recording an event or expense. Owner-name substrings do not exclude different recipients; the sender's name cannot exclude a payment to someone else. Missing/masked recipients, absent own-name configuration, unclear amounts and unconfirmed transfers wait for review. Incoming transfers remain income for review. Security alerts, unsuccessful payments, wallet top-ups and withdrawals retain their exclusion rules.

Added an owner-scoped name setting under Automatic cash imports using existing preferences RLS. Applied migration 20261209175101_folio_transfer_recipient_rules; no new role grants or public functions were added. Configured SA ZIKANG only for the account independently identified by the requested RM643.50 December net cash and its active TNG connection. Its 12 existing monthly entries and RM643.50 net were preserved. Existing Shortcut credentials remain valid.

All 78 unit tests and the production build pass. Extended rollback-only integration checks cover third-party transfers, case/spacing own-name exclusion, own-name payment exclusion, substring distinction, missing/masked recipients, incoming transfers, dry-run isolation, retry idempotence, per-account configuration and RLS read/update isolation. All integration assertions passed with zero fixture users remaining. Security advisor findings are the same intentional receiver/management SECURITY DEFINER and private-table notices, plus the existing password-protection setting. Real TNG transfer format parsing still needs a phone-side dry run against the updated receiver.

Transfer-rule deployment dpl_BgCzEfYa5LseFNuvZ44DeraRmtZG is READY on both existing Folio domains. Live signed-in browser QA confirmed the own-recipient-name field, Save own name control and revised transfer explanation, without saving settings on the separate browser account. Browser warning/error capture was empty. The initial production runtime error/fatal scan was empty. The target phone account's saved SA ZIKANG setting and unchanged RM643.50 monthly net were verified directly in the database. Phone-side dry-run remains enabled and needs a new real notification to confirm its precise format.


## Explicit Yes/No decisions and editable merchant keywords — December 10, 2026

Added Settings → Transaction category rules with owner-scoped create/edit/remove controls. Rules use literal, case-insensitive name-contains matching with normalised spacing. The longest matching keyword wins; ties use creation time then ID. Only Food, Transportation and Entertainment are offered. The target phone account received the requested editable examples: 7-Eleven → Food; Petronas → Transportation; Grab → Transportation. Choosing a category for one payment never silently rewrites these manually managed rules. No new automatic merchant-memory feature was added.

Enabled the target account's Ask before each payment counts in Cash Flow preference. Existing accounts default to their previous automatic behavior until they opt in. A clearly completed payment now produces a persistent review event and a confirmation_required response with event_id, amount, merchant, prompt, suggested category and the three category choices (suggestion first). No cash entry exists until an explicit Yes/category decision. No dismisses the event without creating an expense. Unanswered/dismissed phone pickers leave the event available in the app inbox. Own-name exclusions, ignored security/failed/top-up notifications, source-bound expiring/revocable keys, rate limits and retry identity remain enforced. Digit-containing shops such as 7-Eleven are accepted without treating them as masked account numbers.

POST /api/auto-import/decision accepts only event_id, decision (save/skip), and an allowed category for save. It uses the existing scoped key; no new credential is created. The decision RPC validates key ownership/source, pending-confirmation state and allowed categories, locks the owner and event, and atomically creates at most one normal cash entry. App fallback review enforces the same category restriction for confirmation events. Amount, recipient, date and account cannot be supplied through the device decision API. The internal receipt formatter has browser/device execution revoked.

Migration 20261210051109_folio_import_decisions_and_keyword_rules was applied. Both rollback-only integration suites passed with zero fixture users remaining. Checks cover pending/no/dry-run financial isolation, affirmative save and retries, explicit choice overriding a suggestion without changing rules, no re-prompt after a saved/skipped event, same-owner/source enforcement, cross-owner rule read/write protection, forbidden extra categories, whitespace/case and longest-keyword matching, literal percent matching, own-name filtering, private-helper permissions, revoked keys, rate limits and app fallback. Existing import/transfer tests continue to pass. All 83 unit tests, frontend TypeScript checking and the optimized production build pass.

The security advisor reports the intentionally key-authenticated receive_auto_import and decide_auto_import SECURITY DEFINER APIs, owner-checking management/review functions, the existing private-table notices and the pre-existing optional leaked-password protection setting. New rules use owner RLS with USING and WITH CHECK. Relevant diagnostic documentation: https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable and https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable.

The phone-side prompt requires adding If/Choose from Menu/Choose from List and decision POST actions to the existing Shortcut. A detailed, variable-based guide is included in Settings. No change made here edits the user's iPhone Shortcut or proves lock-screen picker behavior. The Folio inbox is the fallback whenever a prompt cannot be answered. Existing financial records were not rewritten.

Decision/rules deployment dpl_C12J4a4j25QpCJu4zvPQ9ALb8JGR is READY on the existing Folio domains. Live signed-in browser QA verified the opt-in confirmation control, keyword editor and its exactly three category options, plus the expanded Shortcut guide and correct decision URL. The separate browser account was not modified; the target phone account's approval mode and three presets were configured through a scoped native query. Browser warning/error capture was empty. An unauthenticated live decision POST returned HTTP 401. Phone-side menu setup and real-phone confirmation are still required; backend tests do not establish that those iPhone actions have been configured.


## Overview account dashboard and spending forecast — December 10, 2026

Rebuilt the homepage around the supplied layout: a muted green overview with total net assets, a seven-day percentage comparison, month-to-date money in/out/net, a right-hand Accounts card, and aligned Transaction activity / Spending forecast panels below. Accounts show cash, stock investments, gold and Pokémon amounts and asset shares in the selected base currency. Cash in Accounts retains the all-time recorded balance; the separate cash-flow figures remain strictly current-month. Existing configurable widgets remain available under More portfolio details. Other asset pages, cash-flow charts, notification imports and transaction data are unchanged.

The new overview helpers calculate complete totals without silently replacing missing valuations with zero. Weekly comparison reconstructs holdings seven calendar days earlier using captured prices and FX observed by the Malaysia closing cutoff; it does not substitute current prices or purchase-cost estimates for missing history. Missing or non-positive comparison baselines display an unavailable state. Account percentage bars are withheld for incomplete or negative-balance allocations.

The cash-only spending forecast uses recorded expense pace over the most recent seven days (or the shorter explicitly identified tracking history), projects spending from tomorrow to calendar month-end, and subtracts it from the existing cash balance. It assumes no future income or investment liquidation. A saved monthly budget additionally shows the projected budget remainder or overrun. Deficits remain visible, missing conversion rates produce an unavailable state, and month-end has zero future days. The forecast chart supports point hover and keyboard focus with date/value feedback. Main activity is current-month only, newest-saved first, initially 20 records, with expansion in groups of 20.

All 90 tests and the optimized Next.js production build pass. New regressions cover complete account shares, missing valuations, historical investment/FX comparison without future quotes, week/month boundaries, short tracking histories, deficits, leap-day month-end, forecast conversion failures, and newest-added/current-month activity. Existing cash-widget regressions now verify lifetime account values and separate monthly cash flow. git diff --check passes.

A temporary local fixture verified the populated desktop and 390px mobile layout, activity expansion and keyboard-driven forecast feedback without creating financial records. The fixture was removed before the final build and deployment. Local and live browser warning/error logs were empty. Live signed-in QA verified total assets, weekly percentage, all four account links/shares, monthly zero-state cash flows, empty activity/forecast states, Gold account navigation, retained widget disclosure, dark theme and mobile layout. Theme and viewport were restored after QA. The separate browser account has gold holdings and no cash records; a populated live forecast was not claimed for that account.

Automatic approval review initially required explicit permission for sending source to the existing Vercel project and updating production. The user explicitly approved that destination and side effect. Deployment dpl_DsBbaRPSAndq5G1YHp3eci6V8Yjm is READY on folio-finance-zikang.vercel.app and folio-finance-beige.vercel.app. No database migration or financial record mutation was required.

## Unified green application design — December 10, 2026

Applied the requested shared light-green token sheet, Inter typography, tabular figures with muted decimal fractions, black active navigation pills, green hero gradients, glass controls, rounded white bento cards and soft list rows across Overview, Cash flow, Stocks, Pokémon, Gold, Notifications, Reports and Settings. The existing hash routes remain intact. Asset pages share one financial hero and metrics template; existing holdings forms, quotes, daily gain/loss, buy/sell actions and history remain available. Overview preserves all-time account balances alongside strictly monthly cash-flow figures and the existing cash-only forecast calculations.

Phone layouts use a full-width green hero, rounded white lower sheet, compact holdings/transaction rows and a persistent frosted dock with a native-dialog More drawer. Cash Flow additionally has current-month category filter pills. Notifications use actual unread counts and owner-scoped read actions. Settings groups the original forms under six categories without replacing their save operations. Reports retains PDF preview/download and adds formula-escaped CSV downloads with explicit currency/unit columns; generated-report re-downloads are explicitly session-only and capture the report that was generated.

All 94 tests and the optimized production build pass; git diff --check passes. New regressions cover decimal formatting, asset cost/value currency conversion and unavailable valuations, CSV formula escaping, and gold quantity/valuation units. A synthetic PDF export produced a valid %PDF- header (24,222 bytes); synthetic CSV summary and activity output were checked. No database migration, finance record mutation, or credential rotation was performed. Temporary preview fixtures were removed before the final build and deployment.

Local visual QA covered populated Overview, Stocks and Cash Flow on desktop, Cash Flow and Reports at 390px, and the native More drawer. Numeric wrapping, chart-label contrast and a legacy purple dock highlight found during review were corrected. The browser connection became unavailable during download testing, so a full signed-in live walkthrough of all eight routes and a completed browser download are not claimed. The final retained aggregate daily gain/loss pill was covered by compilation and existing calculation tests, not an additional visual pass.

Production deployment dpl_8C3ry4f4dqfscRqYR6gpRLgzQAos is READY on both existing Folio domains. A normal TLS-verified request to the live homepage returned HTTP 200; its published stylesheet contains the shared tokens, hero bento, mobile dock and Inter font. The initial latest-deployment runtime scan returned no error/fatal logs. Publishing used the user's existing explicit authorization for this Vercel project.

## Transaction category icons — December 10, 2026

Replaced generic cash wallet icons in Overview activity with category-specific Lucide icons and added the same icons at the front of Cash Flow transaction rows, including archived months. Food uses utensils, Gamble/Gambling uses dice, Entertainment uses a clapperboard, Transport/Transportation uses a bus, Bills uses a receipt; additional common categories have matching icons and unknown categories retain a wallet fallback. Matching ignores capitalization and surrounding/repeated whitespace. Investment activity retains its asset icon. Shared green icon tiles fit desktop rows and the compact phone layout; decorative SVGs are hidden from assistive technology because the category is already written in each row.

All 94 existing tests and the optimized production build pass. A server-rendered smoke check verifies seven mappings, uppercase Food, transport aliases, the Other fallback and one leading icon per rendered cash transaction. No categorization rules, transaction ordering, financial data or forms were changed. No new live visual walkthrough is claimed for this small presentation change.

Deployment dpl_81dJkuvUzaa5MZ86qr3U9kMDCUuV is READY with both existing production aliases assigned.

## Pale homepage layout and non-payment notification filtering — December 10, 2026

Restored the homepage arrangement from the supplied reference: total net assets and weekly change above three month-to-date money-in/money-out/net figures on the left, Accounts on the right, then Transaction activity on the lower left and Spending forecast on the lower right. Removed the embedded forecast and duplicate account mini-cards introduced by the earlier redesign. Accounts remain accessible in the phone stack. Existing calculations, category icons, activity expansion, account links, forecast interaction and Add income actions are retained.

The new homepage-only stylesheet uses pale sage page, board, forecast and navigation surfaces with dark text. The sidebar, topbar buttons and phone dock blend into that palette; large dark-green gradients are absent from the light homepage. Other routes retain their existing design. Dark mode remains supported through separate neutral dark tokens.

The notification parser now returns ignore when neither the title nor body contains a recognisable RM/MYR amount. Both TNG and RYT follow this rule. The existing authenticated receiver's ignore path avoids creating an import review event or cash entry; unrelated messages and foreign-currency-only messages therefore do not produce a new review item. Valid RM/MYR payments, transfers and genuinely ambiguous amount-bearing notifications continue through the existing decision/review process. Previously queued items are not deleted or rewritten.

All 95 tests, the optimized production build and git diff --check pass. The new regression covers both sources, amount-free payment/transfer/refund messages, plain numbers without currency, a bare RM label, foreign-currency-only messages, RM/MYR case/spacing/formatted amounts, an amount in the title and ambiguous RM amounts. Local desktop and 390px phone visual checks used a temporary synthetic fixture, confirmed the restored card placement and readable light forecast, and returned no browser warnings/errors. The fixture was removed before the production build; no real financial record, device credential or database schema was changed.

Deployment dpl_5LrsNgiXUHPMtWL3Gd7cd8QRZpeN is READY on both existing production domains. Signed-in live desktop and 390px phone review confirmed the restored sections, blended pale navigation and retained dock. The browser account has no cash entries, so its live activity/forecast empty states were checked; the populated chart and category icons were checked in the local synthetic fixture. Browser warning/error capture was empty, and the temporary viewport override was reset. Live notification capture on the user's iPhone was not triggered during this verification.

## Warm Ivory palette across Folio — December 13, 2026 (MYT)

Applied the user's chosen option 3 through the shared CSS tokens: #FAF8EF to #EEEFDF hero gradients, #FFFDF7 card/row surfaces, #33392B primary ink, a warm cream page and navigation palette, and muted olive chart lines. Replaced dark-gradient overlays and white hero labels with readable dark labels, axes, controls and empty states across the asset, Cash Flow, Notifications, Reports and Settings templates. Homepage aliases now inherit the same palette while preserving its restored layout. Phone headings, summary cards and dock use matching light surfaces. Semantic income/loss colours, category icons, animations and the dark theme control remain supported; dark-theme tokens use neutral charcoal and olive colours.

Changes are limited to app/system.css and app/home.css. Existing layout dimensions, routes, data handling, notification-import filtering and financial forms were not modified. The optimized production build and git diff --check pass. No new tests were added for the CSS-only palette change, and financial calculation tests were not rerun for this styling task.

Deployment dpl_8ZJ1EbhQSYefa7yhs2rhJAsuAWia is READY on both existing production domains. Live signed-in review visited all eight routes and verified the shared hero gradient/dark-ink computed styles. Screenshots checked Stocks, the populated Gold performance chart, Overview and the 390px Stocks layout; phone header, side-card and dock colours were also inspected. This browser account has gold holdings but no stock holdings, so a populated stock chart was not claimed. Browser warnings/errors were empty. The temporary viewport override was reset. No financial records or credentials were changed.

## Remove the remaining olive cast — December 13, 2026 (MYT)

After the user identified a green tint in the forecast, changed the shared palette from olive ivory to neutral cream/beige: #FFFAF3 to #F3E8D8 card gradients, #FAF8F5 page background, #FFFDFA surfaces, #3D342D ink and #8A7059 taupe chart strokes. Navigation, generic icon backgrounds, allocation cards, and the homepage account-colour tokens now use coordinated beige/taupe colours. Positive/negative financial status colours remain semantic accents. Dark-mode surfaces now use neutral brown/charcoal rather than olive.

Only app/system.css and app/overview.css changed for this follow-up. The existing homepage layout, forms, imports, calculations and data were preserved. The optimized production build and git diff --check pass; no new tests were added or financial tests rerun for the CSS-only correction.

Deployment dpl_DbEh97mRDPsCpx6UpCprUmDxA65Y is READY on both existing domains. Live desktop review confirmed the forecast background is rgb(243, 232, 216), matching neutral beige, and the populated Gold chart stroke is rgb(138, 112, 89), matching taupe. The forecast on this separate browser account is an empty state; a populated forecast was not claimed. Shared asset heroes use the new cream/beige gradient. Browser warnings/errors were empty. No finance data or preferences were changed.

## Restore the light palette; isolate the forecast correction — December 13, 2026 (MYT)

The user clarified that only Spending forecast and its chart should lose their green tint. Restored app/system.css and app/overview.css exactly from the earlier light Warm Ivory deployment dpl_8ZJ1EbhQSYefa7yhs2rhJAsuAWia. The only source difference from that earlier deployment is app/home.css: forecast-local custom properties set its light background to #FCFAF6 and its chart/grid/fill/point accent to #8C7B6B. A forecast-local dark-mode counterpart is provided. The custom properties are set on the forecast element, so account icons, navigation, other cards and other pages inherit the original light palette.

The optimized production build and git diff --check pass. The deployment source comparison confirms only app/home.css differs from the chosen pre-correction snapshot. No layouts, financial logic, data, forms or preferences were changed, and no new tests were added for this isolated CSS correction.

Deployment dpl_BzmgGzvtCnvNHX9iZ95UpsNkyjhY is READY on both existing production domains. Live review verified the original global light palette (#FAF8EF/#EEEFDF heroes and #627B55 chart accent), while the forecast alone uses rgb(252, 250, 246) and local #8C7B6B. Its empty-state screenshot was checked on the separate browser account; no populated live forecast was claimed. Browser warnings/errors were empty.


## Transfer decisions, deferred income and actual monthly Gamble replacement — December 13, 2026 (MYT)

Updated the parser, authenticated receive/decision RPCs, pending-only review UI, notification review links and category rules. All recognised payments now require approval regardless of legacy auto-save flags. Incoming receipts use a separate status and notification presentation for later phone setup. The user's existing local appearance/font changes were preserved; no new visual redesign was made for this task.

All 100 Node tests, app TypeScript, Edge TypeScript and the production build pass. Three SQL integration suites run only against synthetic accounts inside rollback transactions. They verify owner/source isolation, rule matching, Shopping, incoming categories, Yes/No, deduplication, revoked keys/rate limits, pending notifications, and private helper permissions. The Gamble suite verifies positive, negative and zero nets, cross-month and cross-owner boundaries, lowercase categories, currency conversion, missing-FX rollback, editing, import-link preservation and retry safety. No fixture users remain.

Historical consolidation reduced six actual Gamble ledger entries into two monthly entries: November +MYR444 and December +MYR30, preserving both net totals and the latest saved dates. Original snapshots are retained in a private RLS-protected audit table with no client grants. No non-Gamble ledger data was changed by that migration.

Security advisors retain existing intentional key-authenticated SECURITY DEFINER RPC warnings and the prior leaked-password-protection warning. The new audit table's no-policy info is intentional deny-all client access; no public/client privileges were granted to it or the consolidation helper. iPhone Shortcuts and native Notification Centre behavior have not been changed or tested in this release.

Production deployment dpl_Ei36woCUT1UB8aqa6ywJctB2YNcD completed successfully. Signed-in live verification on the separate browser account confirmed the pending-only Cash Flow empty state, mandatory decision explanation, four outgoing/four incoming category guidance and deferred-income setup instructions. No browser warnings/errors were captured. No credentials were generated and no actual import was saved during browser checks.


## Monthly expenses, budget allowance and compact filters — December 14, 2026 (MYT)

Cash Flow now uses monthly expenses as its leading figure and a category doughnut with existing hover/focus/touch details. The right hero contains money in, net cash flow, remaining monthly budget and daily allowance, plus the original monthly budget form/removal controls. Daily allowance includes today, handles month ends and leap years, converts configured budget currencies and stays at zero when over budget. No configured budget or missing rates yield unavailable allowance values. Savings rate, projected month-end, the old income/expense breakdown and duplicate Cash Flow Income/Expense buttons no longer render. Search/type/date/category filters are inside a compact filter-icon drawer. Cash transactions show ten newest saves initially and expand ten at a time. Archives, recurring entries and import review remain.

Shared small text was increased by two pixels, Overview now uses the same dark active navigation pill as other routes, and its decorative market SVG was removed. The existing light page/card palette and category icons remain. No database, import/Shortcut logic or actual finance data was changed.

All 101 Node tests and the optimized production build pass. New financial tests cover inclusive remaining days, last-day allowance, February leap/non-leap boundaries, overspending, currency conversion, missing budget/rates and zero limits. The existing history rendering test now checks ten newest rows and expansion. A temporary local fixture showed 24 synthetic transactions at desktop and 390px widths: category hover displayed Entertainment, MYR108.00 and 26.1%; Show 10 more increased rendered rows from ten to twenty. There was no horizontal page overflow and captured browser warnings/errors were empty. The fixture and its generated development types were removed before the final clean production build.

Production deployment dpl_AzbKEaVT1qCNHnWME8KtjkLitC7z is READY on the existing Folio domains. The browser connection became unavailable after local visual checks, so signed-in live interaction checks were not claimed. Public HTTP/source checks and runtime log checks were used to verify publication instead.


## Cash Flow styling on asset pages and stock company logos — December 14, 2026 (MYT)

Stocks, Gold and Pokémon now share Cash Flow's light chart/summary bento and full-width ledger. Redundant lower metric panels and duplicate Add/Buy buttons were removed; existing header actions, holdings sorting, sell/edit/link controls, Gold spot data and Pokémon provider history remain. The right summary contains cost, current value, unrealized return, share and top performers. No financial data, import flow or database schema was modified.

All 102 Node tests pass, including logo source normalization, invalid ticker rejection, bundled PNG integrity and non-image fallback rendering. App TypeScript and the optimized production build pass. A temporary local fixture exercised all three asset heroes and holdings at desktop and 390px phone widths. The desktop hero cards had equal heights; all seven stock logo files loaded, and the compact filter drawer opened. Phone layouts had no horizontal page overflow. Captured console warnings/errors were empty. IREN's white logo lettering uses a dark identity tile for contrast. The temporary fixture was removed before production build.

Production deployment dpl_wMFigbu9YzaTYU1GrzndPmJddqd8 is READY on both existing Folio domains. Signed-in live review on the separate browser account confirmed the empty Stocks redesign, populated Gold chart/summary, equal-height desktop cards, working compact filter drawer and visible Add/Refresh controls at phone width without horizontal page overflow. All seven published logo files match their bundled source bytes, and the new CSS is present. Browser console and deployment runtime error checks were empty. No stock holdings or Pokémon cards exist in the browser account, so their populated layouts were verified with the local synthetic fixture instead. No finance records were saved during verification.
