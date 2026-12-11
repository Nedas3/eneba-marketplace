# Progress log

## 2026-12-09 — Session 1: plan review + Phase 1 (setup & deploy skeleton)

**Plan**
- Reviewed the assignment and draft plan. Decisions: Postgres on Neon + Laravel on Render (Docker) + Vite SPA on Vercel; deep areas = search and checkout/key fulfillment (auth kept basic, email verification and account deletion dropped); guest cart merged into the account at login.
- Rewrote [build plan](build-plan.md): full data model, API list, feature specs, phases, test plan, README checklist.

**Built**
- Repo `eneba-marketplace` (public): https://github.com/Nedas3/eneba-marketplace
- Backend: Laravel 13 / PHP 8.6, Postgres, Sanctum installed, `pg_trgm` migration, `GET /api/health`, CORS limited to `FRONTEND_URL`, PHPUnit tests, Dockerfile + start script (migrates on boot), `render.yaml`.
- Frontend: Vite + React + TS, React Router, TanStack Query, Tailwind (placeholder tokens), health check on homepage, "waking up the server" notice for Render cold starts, Vercel SPA rewrite.
- GitHub Actions CI: backend tests against Postgres + frontend lint/build — passing.

**Deployed**
- API: https://eneba-api-ooj5.onrender.com/api/health → `{"status":"ok","db":"ok","pg_trgm":true}`
- Frontend: https://eneba-marketplace-alpha.vercel.app
- Database: Neon project `small-mouse-78858915` (Frankfurt), linked via `neon init --no-config`; connection strings in gitignored `.env.local`.

**Problems hit & fixes**
- Pest doesn't support PHP 8.6 yet → using PHPUnit (plan updated).
- Laravel Boost install blocked by the permission check → skipped, not needed.
- GitHub rejected the push (email privacy setting) → commits rewritten to the GitHub no-reply address before the first push.
- Render build failed: `docker-php-ext-install opcache` — OPcache is built into PHP since 8.5 → removed from Dockerfile.
- Render start failed: `invalid sslmode value "require_"` — the copied `DB_URL` had a trailing newline → `config/database.php` now trims `DB_URL`; copy commands strip newlines.
- Neon password was pasted into the chat (which becomes a public log) → password reset via `neon roles reset-password`, `.env.local` re-pulled, Render `DB_URL` updated; old password confirmed rejected.
- Render kept the old password after "Save" without redeploy → must use "Save, rebuild, and deploy".
- iCloud Drive (syncing the Desktop) created ~60 " 2" conflict duplicates in the repo and offloaded some files → deleted the duplicates (all identical, older or empty) and moved the repo to `~/Developer/eneba-marketplace` (not synced). Tests + build verified after the move.

## 2026-12-09 — Session 1 (cont.): Phase 2 (data model & seed)

**Built**
- Migrations for the full data model (lookups, products with trigram index + DLC parent link, sellers, offers, orders/order items, encrypted product keys with a partial index on unsold keys, cart items, homepage blocks, banners).
- Models + relationships; `ProductKey::available()` and `Offer::withAvailableStock()` (stock = count of available keys, expired reservations count as available).
- Catalog data from Steam's public store (RAWG sign-ups were down): `php artisan catalog:fetch-steam` → `database/data/steam-catalog.json` (199 games + 30 DLCs, real prices/genres/images) + hand-written gift cards/subscriptions. 240 products, 844 offers, 4794 keys.
- Deterministic seeders (fixed random seed, no Faker), demo account `demo@example.com` / `demo-password`, homepage layout + banners.
- `app:seed-if-empty` at container start: production is seeded on the server (keys need the server's APP_KEY), never twice, in one transaction.
- `/api/health` reports the product count; live shows `"products":240`.
- CI: new Docker job builds the production image and starts it like Render (migrate, seed, Apache) before anything deploys.
- Render CLI installed and signed in (workspace "My Workspace", service `eneba-api`), so deploy status/logs can be read without copying from the dashboard.

**Problems hit & fixes**
- iCloud " 2" duplicates and offloaded files → repo moved to `~/Developer/eneba-marketplace`.
- Seeder bug: genre cache updated inside a PHP arrow function (captures by value) → duplicate genre insert → plain loop.
- Render deploy failed: ~1,700 single-row queries to remote Neon took 146 s before Apache started → Render's port check gave up. Reproduced on a temporary Neon branch; rewrote seeder with bulk inserts (~20 queries, 6 s) and one transaction.
- Render deploy failed again: `mb_strimwidth()` undefined — php:8.6 image has no mbstring; Symfony's polyfill hid it from Composer. Dockerfile installs mbstring if missing and fails the build on missing extensions; CI Docker job added.

**Next: Phase 3** — design tokens + base components, products endpoint (filters, facets, sort, pagination), trigram search, autocomplete.

**Reminder:** run `/export` and save this session to `docs/ai-log/`.

## 2026-12-09 — Session 1 (cont.): Phase 3 (store & search)

**Workflow change:** from this phase each step is proposed (endpoints, data shapes, files, tests) and approved before coding; every proposal starts with the list of steps still left.

**Built** (7 steps, each committed and deployed separately)
1. `GET /api/products`: filters (platform, region, genre, type, price in euros), sorts (popular, price ↑/↓, newest, name), 24 per page. Price = cheapest offer with an available key matching the platform/region filters; out-of-stock products listed with `in_stock: false`, excluded by price filters, last in price sorts. Validation → 422.
2. Search: `q` matches by substring (partial names) or `pg_trgm` word similarity ≥ 0.55 via `<%` (typos, uses the GIN index). Threshold chosen by scoring real catalog names. Relevance sort (exact → prefix → contains → similarity → popularity). "Did you mean" (`suggestion`) when nothing matches. `GET /api/search/suggest` (top 8, 120 req/min per visitor; Render's proxy trusted so the limit sees real IPs).
3. Facets: result count per platform/region/genre/type option; each group applies every other filter but not its own (OR within a group, AND across). `GET /api/filters` lists options + in-stock price range.
4. Design: colors, Metropolis font, radii, shadow and 1200 px width taken from eneba.com's public stylesheet. Own "playkeys" wordmark (no Eneba logo), wide Steam covers kept uncropped. Base components: Button, Price, DiscountBadge, PlatformBadge, ProductCard, Skeleton, Container.
5. Header search with autocomplete: 250 ms debounce, stale requests cancelled, ARIA combobox keyboard support. Frontend tests added (Vitest + React Testing Library, run in CI).
6. Store page `/store`: all state in the URL (same names as the API), filter sidebar with counts, price range, sort, active-filter chips, pagination, "Did you mean", invalid-link and error messages, mobile filter panel.
7. Live check: typo/partial searches (`witchr`, `elden rnig`, `baldurs gate`, `hell`, `cyberpnuk`, `red ded`) return the right game first; `eldn rng` suggests ELDEN RING; CORS OK; warm responses 0.17–0.27 s.

**Tests:** backend 29 (PHPUnit), frontend 24 (Vitest). CI runs both + the Docker start check.

**Problems hit & fixes**
- `price_max` with Laravel's `gte:price_min` failed when `price_min` was missing → rule only added when `price_min` is present.
- Offers are unique per product + seller + platform + region → test helper creates a seller per offer.
- `pluck()` can't read a raw `count(*)` column → aliased as `total`.
- Fetching eneba.com through the web tool returned no CSS → downloaded the public stylesheets with curl and counted the most used colors/fonts.
- Headless Brave can't render pages in this environment → no automatic screenshots; the user checks the UI in the browser.
- TypeScript couldn't infer the suggestion query type with `keepPreviousData` → explicit generic.
- oxlint flagged `setState` inside an effect (search box URL sync) → adjusted during render instead.

**Next: Phase 4** — product page (offers from several sellers) and homepage blocks fed by their own endpoints.

**Reminder:** run `/export` and save this session to `docs/ai-log/`.

## 2026-12-09 — Session 1 (cont.): Phase 4 (product page & homepage)

**Built** (5 steps, each committed and deployed)
1. `GET /api/products/{slug}`: details, genres, screenshots, base game (DLC) or DLC cards (game), and every offer that can be bought now (has an available key), cheapest first, then higher-rated seller. Stock per offer. Lowest price = first offer, so it always matches the store card. Fixed number of queries however many offers (tested). API 404s return `{"message":"Not found."}` without internal class names. Discount maths shared in `App\Catalog\Pricing`.
2. Product page `/product/:slug`: gallery (cover + screenshots), price panel, offers with "Best price" and "Only N left", platform/region choice kept in the URL, collapsible description, details with genre links to the store, DLC cards, not-found/error states. ScrollRestoration: new pages start at the top, Back restores position, store filter changes keep it.
3. Homepage API: `GET /api/homepage` (active blocks in position order with the endpoint that feeds each) and one endpoint per block: `/api/blocks/banners`, `bestsellers`, `deals`, `new-releases` (`?limit=1..24`). 60 s cache + ETag. New releases = released games and DLCs, newest first.
4. Homepage: renders whatever the layout lists, each block loading its own endpoint; banner slider (auto-advance, pauses on hover/focus, respects reduced motion, arrows/dots), horizontally scrolling product rows with "See all"; per-block loading and error states; unknown block types skipped, empty blocks hidden.
5. Live check of "blocks reorder/disable by DB change only": on the production database moved Top deals above Bestsellers and switched off New releases → live API and site (confirmed by the user) followed without any code change or redeploy → original layout restored.

**Tests:** backend 44 (PHPUnit), frontend 37 (Vitest).

**Problems hit & fixes**
- Frontend tests: a price shown twice on purpose (panel + cheapest offer) and badge text inside the seller name broke exact text queries → asserted on row text instead.
- Homepage tests read headings before every block had loaded → tests wait for the final page.
- Banner text overlapped the previous-slide arrow (reported by the user) → text starts at 64 px from sm up, clear of the arrow.

**Next: Phase 5** — Sanctum auth (register, login, logout, protected routes, login rate limit), guest cart that merges at login.

**Reminder:** run `/export` and save this session to `docs/ai-log/`.

## 2026-12-10 — Session 2: Phase 5 (accounts & cart)

**Built** (5 steps, each committed; deployed after steps 1, 2 and 4)
1. Accounts API (Sanctum bearer tokens, since frontend and API are on different domains): `POST /api/auth/register`, `login`, `logout` (revokes only the current token), `GET /api/auth/me`. Tokens stored hashed, expire after 7 days. Login limited to 5 failed attempts per email + IP with `Retry-After`; same message for unknown email and wrong password, with a dummy hash check so timing doesn't reveal which. Register limited to 10/min.
2. Accounts frontend: login and register pages (field errors from the API, rate-limit message, demo "Fill in"), header account menu, protected `/account` that sends guests to login and back (`?next=`, other sites ignored), token kept across reloads and synced between tabs, expired token = logged out.
3. Cart API (logged-in users): `GET /api/cart`, `PUT /api/cart/items/{offer}` (sets the quantity 1–10, refused above stock: "Only N left." / "This offer is sold out."), `DELETE /api/cart/items/{offer}` (204 even if absent), `POST /api/cart/merge` (guest cart at login: larger quantity wins, capped by stock and 10, skipped offers listed with a reason `not_found` / `sold_out`, same result if sent twice). Writes are upserts on the `(user_id, offer_id)` unique index, so simultaneous requests update one line. Lines without enough keys stay in the cart but are left out of the total. Fixed number of queries however many lines.
4. Cart frontend: guest cart in localStorage with a copy of each offer's details (checked on every read; broken or old-format values reset to an empty cart), Add to cart on every offer, header cart count, `/cart` page with quantity buttons, remove, sold-out/low-stock messages and summary ("Log in to check out" for guests). At login the guest cart is merged into the account cart, with a notice for skipped items; if the merge fails the guest cart is kept and retried on the next load.
5. Live check: 18 API checks on production passed (login required, quantity and stock errors, merge reasons, merging twice, 5 simultaneous writes → one line, delete twice, old token refused after logout), CORS allows PUT/DELETE/POST with a token from the Vercel site. The user tested the full browser flow (guest add → reload → login merge → logout). The check account was deleted from production afterwards (with the user's approval).

**Tests:** backend 70 (PHPUnit), frontend 75 (Vitest).

**Problems hit & fixes**
- API 404s exposed internal model names → plain `{"message":"Not found."}` for every `api/*` 404 (done in Phase 4, extended to the cart routes).
- Logging out on a protected page sent the user to the login page → navigate home first, then log out (found by a test).
- oxlint `only-export-components` warnings → context/hooks split from the provider components (`authContext.ts` / `AuthProvider.tsx`, `cartContext.ts` / `CartProvider.tsx`).
- A cart request started before the login merge could overwrite the merged cart → pending cart requests are cancelled before the merged cart is stored.
- Background CI watcher looked runs up by short commit id, which `gh` doesn't match → watched the run by its id instead.

**Next: Phase 6** — checkout: reserve keys, simulated payment, reveal keys to the buyer, order history on the account page.

**Reminder:** run `/export` and save this session to `docs/ai-log/`.

## 2026-12-10 — Session 2 (cont.): Phase 6 (checkout, keys & orders)

**Built** (6 steps, each committed; backed up on the `phase-6-wip` branch, deployed together at the end)
1. `POST /api/checkout` (Idempotency-Key header): one transaction turns the cart into an unpaid order and holds its keys for 15 minutes. Per-user advisory lock; one order per key (a retry gets the same order, the same key with a different body gets 422); prices and stock re-checked against what the user reviewed (409 with the changes, nothing saved); keys locked with `FOR UPDATE SKIP LOCKED`; a new checkout releases the user's earlier unpaid order.
2. `POST /api/orders/{order}/pay` through a `PaymentProvider` interface with a fake provider (`test_success`, `test_card_declined`, `test_insufficient_funds`). Order row locked, so repeated clicks charge once. Expired orders are rejected (409) and stored as expired without calling the provider; success sells the keys and removes the bought offers from the cart; a decline (402) releases the keys and keeps the cart. Buyer only (403).
3. `GET /api/orders` (history, newest first, no key codes) and `GET /api/orders/{order}` (lines, plus decrypted keys for a paid order; buyer only, 403 otherwise; `Cache-Control: no-store`).
4. Checkout page `/checkout`: review, "Test mode" payment choice, Pay. One Idempotency-Key per attempt (reused after a network error, new after a decline, an expired hold or a changed cart); changes listed in plain words with the updated cart; success opens the order page.
5. Orders pages: `/orders` (history with status badges, pagination) and `/orders/:id` (keys hidden until "Reveal key", Copy button that says "Couldn't copy" if the clipboard refuses or is missing, banner right after payment, explanations for failed/expired/unpaid orders, same "Order not found" for someone else's order and a missing one). Cached orders are removed from memory on logout.
6. Parallel checks on a local server with 8 workers: 10 buyers racing for 1 key → exactly 1 order; 10 for 3 keys → 3 orders with 3 different keys; 5 simultaneous checkouts with one key → 1 order; 5 simultaneous Pay clicks → 1 payment; Pay racing a new checkout → always consistent (database checked: no paid order with missing keys, no sold key on an unpaid order).
7. Deployed (`master` → `d16d034` after CI passed on the `phase-6-wip` backup branch; no migrations). Live check on production with two temporary accounts: 24/24 passed (login required, hold lowers stock, same Idempotency-Key → same order / different body → 422, 5 simultaneous Pay clicks → one payment, key on the order page with `no-store`, no codes in history, decline → 402 and key released, failed order not payable, price/cart changes → 409, unknown payment method → 422, other account → 403). CORS allows the `Idempotency-Key` header from the Vercel site. Cleanup with the user's approval: the one sold key was put back on sale and both accounts deleted; stock, orders, users and a per-offer stock fingerprint all match the numbers taken before the check.

8. The user tested the live site: purchase, Reveal and Copy, declined payment, order history and guest checkout all work. The demo account keeps its orders on purpose, so reviewers who log in see a real order history.

**Tests:** backend 106 (PHPUnit, also run in random orders), frontend 98 (Vitest). CI passed on `phase-6-wip` and `master`.

**Lessons learned**
- **Database clock vs app clock (real bug, caught by a test).** The checkout SQL compared stored UTC times with Postgres's `now()`, which runs in the session time zone (+02 locally). A fresh 15-minute hold looked expired at once, so a second buyer could take the first buyer's key. On Neon (UTC) it would have passed and stayed hidden. Tests also can't move the database clock. → Times in raw SQL now always come from the app (`now()` in PHP, bound as a parameter), the same as the existing availability scope.
- **The development database was reset by mistake.** `php artisan migrate:fresh --env=testing` was meant for the test database, but there was no `.env.testing`, so Laravel silently used `.env` (the local development database). Production was not affected; the local database was reseeded. → Added `.env.testing` (local) and `.env.testing.example` pointing at `eneba_test`, and the app now refuses `migrate:fresh/refresh/reset/rollback` and `db:wipe` on any database whose name doesn't end in `_test` (tested, and tried on a throwaway database). Commands against the test database are run with the database named explicitly.
- **Tests that depend on run order.** Tests that commit data (needed to simulate a second buyer's connection) left rows behind for later test classes, and a homepage test assumed fixed database ids. → The concurrency tests empty every table afterwards, the homepage test uses the ids it creates, and the suite is also run in random orders.
- **A seeded "random" catalog that wasn't stable in tests.** The seeder used PHP's global `mt_rand` with a fixed seed. Faker reseeds that global generator with a random seed when one of its objects is garbage-collected, which can happen in the middle of seeding, so the seeding test failed only in some random test orders. → The seeder now has its own generator (`Random\Randomizer` + `Mt19937`, same seed). It gives exactly the same numbers as before, so the catalog is unchanged (checked: same 844 offers and prices).
- **Watching CI by short commit id.** `gh run list --commit` needs the full id; with a short one the watcher never finished → watch the run by its id.

## 2026-12-10/11 — Session 2 (cont.): Phase 7 (polish) — finished

User decisions: include the hardening step (security headers, random-order CI); test the CSP on a Vercel preview deploy before production; the styling pass takes inspiration from eneba.com's layout and feel but copies no logo, images or exact branding; tap targets 44 px (not the proposed 40). Work is backed up on the `phase-7-wip` branch; `master` stays untouched until the deploy step.

**Built so far**
1. Error page for crashes (inside the layout, or on its own if the layout fails), a "new version available" message for page files replaced by a deploy, a warm-up request to `/api/health` when the site opens, and the "Waking up the server" hint on Log in and Register.
2. Mobile pass, measured with a Playwright script (headless Chromium worked this time) that opens 11 pages at 360 and 414 px and reports anything wider than the screen and every tap target under 44 px. Before: 2 pages scrolled sideways and about 40 tap targets were too small. After: 0 and 0. Changes: phone account menu (Orders, Account, Log out; closes on Escape, outside tap and after choosing), cart controls on their own row on phones, offer rows in two tidy lines, all controls 44 px, invisible extra tap area for links inside sentences.
3. Styling pass, inspired by eneba.com's layout and feel. The user took the reference screenshots in their own browser (no automated browsing of eneba.com) and kept them outside the repository; no Eneba logo, images or exact branding were copied, our name, colours and font stay. Changes: two-row header (outlined search, category row with store shortcuts), dark product cards with a thin border, platform strip on the image and a green discount next to the struck-through retail price, product page buy panel (best offer, price, Add to cart, "Compare all N offers") with three key facts under the gallery (buy panel comes first on phones), dark offer rows with seller initials and a "Best price" pill, round filter pills, store filters in boxes, larger headings, a footer with link columns.
4. Loading, empty and error states. One shared message box (`Notice`: information as a polite status, errors as an alert with an optional "Try again") replaced ~12 hand-made boxes; errors now say why they failed ("Can't reach the server. Check your connection and try again." vs "Something went wrong on our side."), also in checkout and forms. Screen readers hear "Loading…" right away (placeholders are hidden from them). The homepage says so and links to the store when it has no blocks or only empty ones. Audit, every state now has a test:

   | Page | Loading | Empty | Error |
   |---|---|---|---|
   | Home | "Loading…" status + placeholders | no blocks / all empty → link to store | layout failed (retry), one block failed (rest still works) |
   | Store | status + placeholder cards | no results, "Did you mean" | list failed (retry), invalid link explained |
   | Search box | (debounced) | "No matches, press Enter" | suggestions failed → same hint |
   | Product | status + placeholders | no sellers, no offers for a filter | not found (404), server error (retry) |
   | Cart / Checkout | status + placeholders | empty cart | cart failed to load (retry), add/pay errors |
   | Orders / Order | status + placeholders | no orders yet | list failed (retry), not found (403/404), server error (retry) |
   | Login check | status | — | check failed: explained, the user stays logged in |
5. Accessibility and performance, each part measured:
   - *Contrast* (WCAG ratio calculated for every text colour on every background): grey and green text on the bright purple panels was 3.6–3.7, red error text 1.6–3.4 everywhere. Panels with grey text now use the dark card style (7.9); red text uses a lighter red `#ff9cb0` (at least 5.1 on every background), red stays for borders and fills. A test reads the colours from `index.css` and fails below 4.5 (checked: putting the old red back fails 6 checks).
   - *Keyboard:* "Skip to content" is the first Tab stop and moves focus to the page content; one yellow focus outline for keyboard use on every control. A Playwright script tabbed through 5 pages: 0 controls without a visible focus.
   - *Layout shift* (how much the page jumps while loading): store 0.39 and product page 0.17 on desktop (guideline ≤ 0.1), caused by the results count appearing late, filter boxes growing and the footer being pushed down. Now 0.00 / 0.00 / 0.04 (home).
   - *Images:* lists load lazily; the first banner and the product's main image download first. All images already had fixed shapes.
   - *Code splitting:* every page but the homepage is its own file. Honest result: main file 133 → 123 KB compressed; most of it is React, the router and the data library, which every page needs.
6. Hardening:
   - *Security headers* in `vercel.json` for every page: a Content-Security-Policy (scripts, styles and fonts only from our site, images from our site and `shared.akamai.steamstatic.com` – the only image host in the database – requests only to our site and the API; no plugins, no forms to other sites, no embedding), plus `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY` and a `Permissions-Policy` that turns off camera, microphone, location, payment and USB. The build has one script file and nothing inline, so no `unsafe-inline` was needed.
   - *Tested locally first:* the production build served with exactly these headers (only the API address swapped for the local one). Playwright went through home, search, login, 404, store filters, product gallery, add to cart, checkout with test payment, reveal and copy key, orders and account: 0 blocked. Three simulated attacks were all blocked: loading an outside script, sending data to an outside site, running injected inline code.
   - *Random test order in CI:* each run picks a seed, prints it with the replay command, and runs the backend tests in that order. Locally 5 seeds, 106/106 each time.
   - *Debug output removed:* a Phase 6.1 test still printed database rows and an API answer into every test run. Removed, and CI now fails on `dd(`, `dump(`, `var_dump(`, `print_r(` or `fwrite(STDERR` in backend code.
   - *Preview check by the user:* the first two console checks said "false" because the tab was on the live site, which didn't have the headers yet; on the preview all five headers were there, no blocks while clicking through, and the phone zoom-out (the live product page overflow fixed in step 2) was gone.
7. Deploy (11 Dec): `master` fast-forwarded to `31c563b`, the commit CI passed and the user checked. CI on master passed, Vercel and Render (dep-dcdsuuc9v7es73agfqpg) went live. A read-only Playwright check of the live site on desktop and phone (headers, homepage, search, store filter, product page and images, page width, login, 404, CSP blocks, JavaScript errors): 24/24. No logins or purchases on production. Then `FRONTEND_URL` on Render went back to the live site only and the API was redeployed: the live site works (24/24 again), the preview and other sites are refused.
   - *User's final check (11 Dec):* live site on laptop and phone, all good. Phase 7 finished.

**Lessons learned**
- *Product page 632 px wide on phones (real bug, found only by measuring).* A CSS grid column of `1fr` can't shrink below its content, and the gallery's thumbnail strip is ~630 px wide, so it stretched the whole page. Reading the code had not caught it; my proposal had only guessed the cart problem. Safeguard: grids use `minmax(0,1fr)` columns, and every page is now measured at 360/414 px with the Playwright script instead of relying on reading layouts.
- *My mistake: unconfigured formatter.* I ran `npx prettier`, which downloaded Prettier and reformatted two files with its defaults (80 columns, semicolons), turning a small change into a ~280-line diff. Caught by checking the diff before committing; reformatted with the project's style (120 columns, single quotes, no semicolons) so only real changes remain. Safeguard: check `git diff --stat` after any formatter run; the project has no formatter config, so pass the settings explicitly.
- *Pointless retries (real bug, found by measuring).* An invalid store link and an unknown product took ~7 s to explain themselves: the data library retries every failed request three times by default, including 404/422 answers that can never succeed. Measured with Playwright (4 requests, 7.4 s), fixed with one rule: retry only a lost connection or a server error (useful while Render wakes up), never a 4xx. Now 0.1–0.2 s. Safeguard: `shouldRetry` with a unit test, set once for the whole app.
- *Unreadable red text since Phase 4 (real bug, found by calculating).* Error messages under form fields used the same red as discount badges: fine as a background, but as text on purple only 1.6–3.4:1. Nobody had checked numbers, only looked. Safeguard: a contrast test over the real theme colours, run in CI.
- *Debug lines committed in Phase 6.1 (my mistake).* While fixing a checkout test I added two lines printing database rows and left them in; every test run since has printed them. Safeguard: a CI step that fails on debug output in backend code.
- *A login token printed in this public chat log (my mistake).* The CSP attack test sent the real local demo token to a fake outside address, and the blocked request's message showed it. It was only the local database's token, and I revoked it at once (logout, then checked it no longer works). Safeguard: attack tests send a fixed fake value, and test output goes through the redaction filter for token patterns.
- *Deploy watcher misread the Render token (my mistake).* It used `\s` in `sed`, which macOS's sed doesn't support, so every Render status request failed and the script kept polling without saying why. Nothing was printed. Safeguard: read the token with `awk` and POSIX classes, and print the API's error message instead of crashing on a missing key.

**Reminder:** run `/export` and save this session to `docs/ai-log/`.

## 2026-12-11 — Session 2 (cont.): Phase 8 (submission) — finished

1. README written (live link, demo account, what to try, scope, architecture and data model diagrams, how the main parts work, API list, tests and CI, running locally, how I used AI, known limitations, credits). Every claim checked against the code or the running API; the check caught four mistakes in the first draft (order status "fulfilled" not "paid", font licence, how filter counts work, an overstated tap-target claim). The user reviewed it and added corrections to "How I used AI".
2. Repo tidy-up: the build plan and this log copied into `docs/` (Obsidian `[[links]]` and heading spans turned into plain Markdown), default Vite and Laravel READMEs replaced with pointers, everything scanned for secrets and personal details before committing.
3. Final check: the read-only live check passed 24/24 (desktop and phone) and the API health check answered; on GitHub all README contents links work and both diagrams render (drawn with Mermaid in a headless browser to catch syntax errors). Submission email drafted for the user to send.
4. Chat history: the final `/export` (80 prompts, the whole session from reading the assignment to the email draft) converted to `docs/ai-log/chat-history.md`: one heading per prompt, the prompt and the answer verbatim in text boxes, a contents list. With the user's approval hidden: the Neon connection string with the old (reset) password, the user's email address (3), the home folder name in paths (40) and a GitHub login name (1). A check confirmed all 9,703 exported lines are in the file unchanged and in order, apart from those replacements.
5. The two local test servers (API and the headers test server) were stopped.

**Project finished.** Live site, repo with README, build plan, progress log and chat history are ready; the user sends the submission email.

