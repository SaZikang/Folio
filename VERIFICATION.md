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
