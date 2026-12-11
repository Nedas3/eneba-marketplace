# Build plan

Written before the project started and kept up to date as decisions changed. Progress and problems per phase are in the [progress log](Claude-log.md).

## 1. Goal
A digital game key marketplace web application in Eneba's style that matches eneba.com. Done when the app is deployed and a visitor can find a game (homepage or search), compare seller offers, add to cart as a guest, sign in, pay (simulated) and receive their key, then see it again in order history.

Deadline: 7 days from receiving the assignment (received ~Dec 8 → due ~Dec 15, 2026 — confirm).

## 2. Scope
- **Go deep:**
  - **Search** — typo tolerance and partial names (Postgres `pg_trgm`), autocomplete, "did you mean", filters with result counts, filters kept in the URL.
  - **Checkout & key fulfillment** — guest cart merged at login, price/stock re-check, key reservation without double-selling, idempotent payment, simulated payment failures, order history with key reveal.
- **Solid basics:** Store, product page, homepage blocks, authentication (register, login, logout, protected routes, login rate limit, seeded demo account).
- **Keep minimal:** Payment provider — simulated, behind a `PaymentProvider` interface so a real one (e.g. Stripe test mode) could be swapped in.
- **Out of scope (justify in README):** seller dashboards, admin UI, email verification, account deletion, reviews, wishlists, multi-currency, real payments.

## 3. Tech Stack

| Layer    | Choice                                                                 |
| -------- | ---------------------------------------------------------------------- |
| Frontend | React + TypeScript, Vite, React Router, TanStack Query, Tailwind, Zustand (cart + auth state, persisted) |
| Backend  | PHP 8.6 + Laravel 13, REST, Laravel Sanctum (bearer tokens)            |
| Database | PostgreSQL (Neon free tier in prod, local Postgres for dev/tests)      |
| Hosting  | Vercel (frontend), Render free web service via Docker (backend), Neon (DB) |
| Tests    | PHPUnit (backend feature tests), GitHub Actions running them on push   |

Why these:
- **Postgres** — `pg_trgm` gives typo-tolerant search inside the database, no extra search service to host. Neon's free tier doesn't expire (Render's free Postgres is deleted after ~30 days, which could fall inside the evaluation window).
- **Bearer tokens instead of cookies** — frontend (`*.vercel.app`) and backend (`*.onrender.com`) are on different domains, and browsers block cross-site cookies. Trade-off: the token lives in localStorage (XSS exposure); acceptable for a demo, noted in README.
- **Vite SPA instead of Next.js** — one backend (Laravel), simpler deploy on Vercel.
- **Render cold starts** — the free server sleeps after ~15 min idle; first request takes 30–60 s. Frontend shows a "waking up the server…" message; README warns evaluators.

## 4. Data Model
All money stored as integer cents, single currency (EUR).

- **users** (id, name, email, password, timestamps)
- **products** (id, steam_app_id, slug, name, type [game, dlc, gift_card, subscription], short_description, description, cover_image_url, screenshots json, developer, publisher, release_date, retail_price_cents, metacritic, sales_count, parent_id [DLC → base game], timestamps)
  - GIN trigram index on `name`
- **platforms** (id, slug, name) — Steam, Xbox, PlayStation, Nintendo, EA app, Ubisoft Connect…
- **genres** (id, slug, name) + **genre_product** (genre_id, product_id)
- **regions** (id, slug, name) — Global, Europe, North America…
- **sellers** (id, name, rating, completed_sales)
- **offers** (id, product_id, seller_id, platform_id, region_id, price_cents, timestamps)
  - one product can be sold on several platforms/regions by different sellers
  - stock = count of available keys (not a stored number)
- **product_keys** (id, offer_id, code [encrypted], reserved_until, order_item_id, sold_at)
  - available = `sold_at IS NULL AND (reserved_until IS NULL OR reserved_until < now())`
- **cart_items** (id, user_id, offer_id, quantity) — server cart for signed-in users
- **orders** (id, user_id, status [pending, fulfilled, failed, expired], total_cents, idempotency_key, payment_reference, timestamps)
- **order_items** (id, order_id, offer_id, product_name, unit_price_cents, quantity) — name/price snapshotted at purchase
- **homepage_blocks** (id, type, title, position, is_active, config json)
- **banners** (id, title, subtitle, image_url, link_url, position, is_active)

## 5. API

| Method | Endpoint | Auth | Purpose |
| ------ | -------- | ---- | ------- |
| GET | /api/health | – | Deploy check (pings DB) |
| GET | /api/products?q=&platform=&region=&genre=&type=&price_min=&price_max=&sort=&page= | – | Store + search results, with facet counts |
| GET | /api/search/suggest?q= | – | Autocomplete (top ~8) |
| GET | /api/products/{slug} | – | Product details + offers |
| GET | /api/filters | – | Filter options |
| GET | /api/homepage | – | Ordered list of blocks: type, title, source endpoint |
| GET | /api/blocks/banners · /bestsellers · /deals · /new-releases | – | Content for each homepage block |
| POST | /api/auth/register · /login · /logout | – / – / ✓ | Auth (login rate-limited) |
| GET | /api/auth/me | ✓ | Current user |
| GET / PUT / DELETE | /api/cart, /api/cart/items/{offer} | ✓ | Server cart |
| POST | /api/cart/merge | ✓ | Merge guest cart at login |
| POST | /api/checkout | ✓ | Create pending order, reserve keys (Idempotency-Key header) |
| POST | /api/orders/{id}/pay | ✓ | Simulated payment → fulfill or fail |
| GET | /api/orders, /api/orders/{id} | ✓ | Order history; keys visible only to the owner |

## 6. Feature Breakdown
- **Store** (`/store`)
  - Filters: platform, region, genre, product type, price range — each option shows how many results it would give.
  - Sort: price ↑/↓, popularity, release date, name.
  - Paginated (24 per page). All filter/sort/page state lives in the URL (shareable, back button works).
  - Product cards show lowest offer price, discount vs retail, platform/region badges; "Out of stock" when no keys left.
- **Search**
  - Header search bar on every page, with autocomplete (debounced ~250 ms) showing cover + price.
  - Enter → `/store?q=…` — search and store share one endpoint and one results page.
  - Matching: substring + trigram `word_similarity` so typos ("witchr") and partial names ("elden") work; results ranked by match quality.
  - No results → "Did you mean …?" using the closest product name.
- **Product page** (`/product/:slug`)
  - Cover, description, genres, release date, platform/region info.
  - Offers table sorted by price: seller name, rating, completed sales, platform, region, stock, "Add to cart". Best offer highlighted.
- **Homepage** (`/`)
  - Frontend fetches `/api/homepage` → renders blocks in the order the DB gives.
  - Each block component fetches its own endpoint and loads/fails independently (skeleton while loading, block hidden on error).
  - Each block has its own data source: banners table, bestsellers from order items + seeded sales counts, deals from offer price vs retail price, new releases from release date.
  - Frontend only maps block `type` → component; no content is hardcoded.
- **Cart**
  - Works for guests (persisted in localStorage). On login/register, the guest cart is merged into the server cart (quantities summed, capped at available stock), then local cart cleared.
  - Shows stock warnings if quantity > available keys.
- **Checkout & payment**
  - `/checkout` requires sign-in → redirects to login and back.
  - `POST /checkout`: in one transaction, re-checks prices and stock, snapshots prices into order items, reserves keys for 15 min (`SELECT … FOR UPDATE SKIP LOCKED`, so two buyers can't get the same key). If a price changed or stock ran out, returns what changed so the user can confirm.
  - Idempotency key per checkout attempt → double-clicking "Pay" can't create two orders.
  - Payment step: pick a test scenario (success / card declined / insufficient funds) — no real card fields. Clearly labelled "Test mode".
  - Success → order `fulfilled`, keys marked sold, cart cleared, redirect to order page with keys revealed. Failure → order `failed`, keys released, error shown, user can retry.
  - Expired reservations are released automatically by the availability condition (no cron needed on Render free tier).
- **Orders** (`/orders`, `/orders/:id`)
  - History list; detail page with "Reveal key" + copy button. Users can only see their own orders (403 otherwise).
- **Authentication**
  - Register (name, email, password + confirmation), login, logout. Validation errors shown inline.
  - Login rate-limited (5/min). Passwords hashed (Laravel default).
  - Seeded demo account (credentials in README).
- **Seed data**
  - ~200 games + ~30 DLCs from Steam's public store data (SteamSpy popularity list + Steam appdetails; RAWG was down), fetched once by `php artisan catalog:fetch-steam` into `database/data/steam-catalog.json`, committed (seeding never calls Steam). Real names, descriptions, genres, images, release dates and EUR retail prices. Gift cards/subscriptions hand-written in `database/data/extra-products.json`.
  - Seeded on the server by `app:seed-if-empty` at container start (keys are encrypted with the server's APP_KEY). Deterministic (fixed random seed), no Faker in production.
  - ~10 sellers, 2–6 offers per product, 0–20 fake keys per offer (some products out of stock on purpose).
- **Styling**
  - Take real colors, font, spacing, radii from eneba.com via browser devtools → design tokens in Tailwind theme.
  - Build header, footer, product card, buttons, badges, price tag first; pages reuse them.
  - Responsive (mobile header with search, filters in a drawer on mobile).
  - Loading skeletons, empty states, error states everywhere.
  - Footer note: "Demo project for the Eneba internship — not affiliated, no real payments."

## 7. Phases

| Phase                      | Target    | Content                                                                                                             | Done when                                                             |
| -------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1. Setup & deploy skeleton | Dec 9     | Local tooling, repo, Laravel + Vite skeletons, Dockerfile, Neon/Render/Vercel, `/api/health`                        | Vercel URL shows data fetched from Render, which read from Neon       |
| 2. Data model & seed       | Dec 10    | Migrations, models, Steam fixture, seeders                                                                          | `migrate:fresh --seed` works locally and on Neon                      |
| 3. Store & search          | Dec 10–11 | Design tokens + base components, products endpoint, filters, facets, sort, pagination, trigram search, autocomplete | Typo/partial searches return the right game; filters reflected in URL |
| 4. Product page & homepage | Dec 11–12 | Product + offers page, homepage layout + 4 block endpoints                                                          | Homepage blocks reorder/disable by DB change only                     |
| 5. Auth & cart             | Dec 12    | Sanctum auth, protected routes, guest cart, merge                                                                   | Guest cart survives login and merges correctly                        |
| 6. Checkout, keys & orders | Dec 13    | Checkout transaction, reservations, fake provider, orders pages                                                     | Full purchase flow works; concurrency + failure tests pass            |
| 7. Polish                  | Dec 14    | Styling pass vs eneba.com, mobile, loading/error states, cold-start message                                         | Side-by-side comparison looks close                                   |
| 8. Submit                  | Dec 15    | README, export AI logs, final deploy check, buffer                                                                  | All deliverables ready                                                |

## 8. Testing
- Backend feature tests (PHPUnit — Pest doesn't support PHP 8.6 yet), run in GitHub Actions against Postgres:
  - Search: typo ("witchr" → The Witcher 3), partial name, filters, sort, facet counts.
  - Checkout: two concurrent checkouts can't get the same key; price change detected; idempotent retry returns same order; failed payment releases keys; expired reservations become available.
  - Auth/authorization: protected endpoints return 401; user can't read another user's order (403).
  - Homepage: layout reflects DB order and `is_active`.
- CI Docker job: builds the production image and boots it like Render (migrate, seed, Apache) against Postgres, then checks `/api/health` reports a seeded catalog.
- Manual run-through of the full purchase flow on the live URL after each deploy.

## 9. Repo Layout
Location: `~/Developer/eneba-marketplace` — outside this Obsidian vault (so Obsidian doesn't index `node_modules`/`vendor`) and outside the iCloud-synced Desktop (iCloud created conflict duplicates and offloaded files in the repo).
```
eneba-marketplace/
  backend/     Laravel API + Dockerfile
  frontend/    Vite React app
  docs/        this plan, progress log, ai-log/ (exported chat transcripts)
  README.md
```

## 10. Rules For Claude
1. Workflow:
- Propose a plan for each phase and wait for my OK before coding
- Work in small steps, one feature at a time
- Run code / tests before saying something works
- Commit to Git after each working step, with a clear message
- Update the progress log ([progress log](Claude-log.md)) after each work session
- Remind me to run `/export` at the end of each session and save it to `docs/ai-log/`
- Don't add features outside this plan without asking

## 11. Deliverables
- GitHub repo + README, covering:
  - live URL + demo account credentials
  - architecture overview (diagram) and data model
  - scope decisions and why (what's deep, what's minimal, what's out)
  - how to run locally, API list
  - "How I used AI" — what I delegated, what I corrected, where the AI was wrong
  - known limitations (cold start, token in localStorage, simulated payments)
- Live URL (Vercel frontend + Render backend)
- Agent chat history (full, both prompts and responses): `/export` of every session in `docs/ai-log/`
- Progress log ([progress log](Claude-log.md))
- This build plan
