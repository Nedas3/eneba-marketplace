# playkeys: a game key marketplace in Eneba's style

> **Demo project for the Eneba internship. Not affiliated with Eneba.**

My Eneba internship assignment: a marketplace for digital game keys where several sellers offer the same game, a buyer compares their offers, pays (simulated) and receives the key.

**Live site: https://eneba-marketplace-alpha.vercel.app**

| Demo account |                    |
| ------------ | ------------------ |
| Email        | `demo@example.com` |
| Password     | `demo-password`    |

The demo account already has a few orders, so the order history isn't empty. You can also register your own account.

> **The first visit can take up to a minute.** The API runs on Render's free tier, which puts the server to sleep after about 15 minutes without visitors. The site wakes it as soon as it opens and shows a "waking up the server" message if it's slow. After that, everything is fast.

No real money and no real keys are involved: payments are simulated and every key is a made-up code.

## Contents

- [What to try](#what-to-try)
- [Scope: what's deep, what's basic, what's left out](#scope)
- [Architecture](#architecture)
- [Data model](#data-model)
- [How the main parts work](#how-the-main-parts-work)
- [API](#api)
- [Tests and CI](#tests-and-ci)
- [Run it locally](#run-it-locally)
- [How I used AI](#how-i-used-ai)
- [Known limitations](#known-limitations)
- [Credits](#credits)

## What to try

1. **Search from the header** with a typo or part of a name: `witchr`, `elden`, `cyberpnk`. Suggestions appear while you type. A search with no matches, such as `eldn rng`, offers "Did you mean ELDEN RING?".
2. **Store** (`/store`): filter by platform, product type, genre, region and price; each option shows how many results it would give. Sort by popularity, price, release date or name. Every filter is kept in the address, so a filtered page can be bookmarked or shared.
3. **Product page:** compare the sellers' offers (price, platform, region, seller rating), with the best price picked out.
4. **Cart as a guest:** add a few keys without logging in. When you log in, the guest cart is merged into your account's cart.
5. **Checkout** (login required): choose a test payment result. "Payment succeeds" delivers the keys at once; "Card declined" or "Insufficient funds" shows the error, releases the held keys and lets you pay again.
6. **Order page:** reveal and copy your keys. They stay in your order history (`/orders`).

The site works on phones too: filters move into a drawer, and buttons and menu items are at least 44 px tall, so they're easy to tap.

<a id="scope"></a>

## Scope: what's deep, what's basic, what's left out

The assignment says a few features done extensively beat many done minimally, so I chose two areas to go deep on.

| Area                | Depth   | What that means here                                                                                                                                                                                                                                |
| ------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Search              | Deep    | Typo-tolerant and partial-name search inside Postgres, suggestions while typing, "Did you mean …?", filters with live result counts, everything in the URL.                                                                                         |
| Checkout and keys   | Deep    | Prices and stock re-checked at checkout, keys held for 15 minutes so they can't be sold twice, protection against double orders and double payments, three simulated payment results, keys encrypted in the database and shown only to their owner. |
| Store, product page | Solid   | Full catalogue with filters, sorting and pagination; product page with gallery, key facts and every seller's offer.                                                                                                                                 |
| Homepage            | Solid   | Four blocks (banners, bestsellers, deals, new releases), each loaded from its own endpoint. Which blocks show, and in what order, is set in the database.                                                                                           |
| Authentication      | Basic   | Register, log in, log out, protected pages, login rate limit, seeded demo account.                                                                                                                                                                  |
| Payments            | Minimal | Simulated, behind a `PaymentProvider` interface so a real provider (for example Stripe in test mode) could be plugged in without touching checkout.                                                                                                 |

**Left out on purpose:** seller dashboards and an admin interface (the catalogue is seeded), email verification and password reset (no email service on the free tier), account deletion, reviews, wishlists, several currencies (everything is in euros) and real payments. Each would take time away from the two deep areas without showing much new.

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>React single-page app"]
    V["Vercel<br/>static files + security headers"]
    R["Render (Docker)<br/>Laravel REST API"]
    N[("Neon<br/>PostgreSQL + pg_trgm")]
    S["Steam image servers"]

    B -- "HTML, JS, CSS" --> V
    B -- "JSON over HTTPS<br/>Bearer token" --> R
    R -- SQL --> N
    B -- "game images" --> S
```

| Layer    | Choice                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| Frontend | React 19 + TypeScript, Vite, React Router, TanStack Query (server data), Tailwind CSS 4. Hosted on Vercel. |
| Backend  | PHP 8.6 + Laravel 13, REST API, Laravel Sanctum bearer tokens. Docker image on Render's free tier.         |
| Database | PostgreSQL 17 on Neon's free tier, with the `pg_trgm` extension for typo-tolerant search.                  |
| Tests    | PHPUnit (backend), Vitest + React Testing Library (frontend), GitHub Actions on every push.                |

**Why these choices:**

- **Postgres with `pg_trgm`** handles typo-tolerant search inside the database, so there is no separate search service to host. Neon's free tier doesn't expire, unlike Render's free database (deleted after about 30 days, which could fall inside the evaluation period).
- **Bearer tokens instead of cookies:** the frontend (`vercel.app`) and the API (`onrender.com`) are on different sites, and browsers block cross-site cookies. The trade-off is that the token is kept in the browser's `localStorage` (see [Known limitations](#known-limitations)).
- **A single-page app instead of Next.js:** there is already a backend (Laravel), so the frontend is just static files, which keeps hosting simple.
- **The server seeds itself:** on start-up the Docker container runs migrations and, if the database is empty, seeds the catalogue (`app:seed-if-empty`). The game data is a committed JSON file fetched once from Steam's public store data, so seeding never depends on Steam being up.

## Data model

```mermaid
erDiagram
    products ||--o{ offers : "is sold in"
    products }o--o{ genres : "has"
    products |o--o{ products : "DLC of"
    sellers ||--o{ offers : "sell"
    platforms ||--o{ offers : "activates on"
    regions ||--o{ offers : "works in"
    offers ||--o{ product_keys : "has"
    users ||--o{ cart_items : "has"
    offers ||--o{ cart_items : "in"
    users ||--o{ orders : "places"
    orders ||--|{ order_items : "contains"
    order_items |o--o{ product_keys : "delivers"
    homepage_blocks
    banners

    products {
        string slug
        string name
        string type "game, dlc, gift_card, subscription"
        int retail_price_cents
        int sales_count
    }
    offers {
        int price_cents
    }
    product_keys {
        text code "encrypted"
        timestamp reserved_until "held during checkout"
        timestamp sold_at
    }
    orders {
        string status "pending, fulfilled, failed, expired"
        int total_cents
        string idempotency_key
    }
    order_items {
        string product_name "copied at purchase"
        int unit_price_cents
        int quantity
    }
    homepage_blocks {
        string type
        int position
        bool is_active
    }
```

- **A product has many offers:** one per seller, platform and region, each with its own price. The stock of an offer is the number of its keys that are neither sold nor held.
- **Order lines copy the names and prices** at the time of purchase, so an order stays correct even if the product or offer changes later.
- **A key is "held"** when `reserved_until` is in the future. A hold simply expires, so no scheduled job is needed to release it (the free tier has no background workers).
- **Seed data:** 240 products (199 games and 30 DLCs from Steam's public data, plus 6 gift cards and 5 subscriptions), 10 sellers, 844 offers and 4,794 keys. Some products are sold out on purpose.

## How the main parts work

### Search ([`ProductQuery.php`](backend/app/Catalog/ProductQuery.php))

- A word in the search is compared with product names by trigram similarity (`pg_trgm`'s `word_similarity`), so `witchr` finds "The Witcher 3" and `elden` finds "ELDEN RING". It uses a trigram index on `products.name`, so it stays fast as the catalogue grows.
- Results are sorted by relevance when searching. If nothing matches, the API returns the closest name for "Did you mean …?".
- **Filter counts** (facets): options in one group are combined with OR, groups with AND. Each group's counts apply the search and all the _other_ groups but ignore the group's own ticks, so with Xbox ticked, Steam still shows how many Steam products there are.
- The frontend keeps the whole search state in the URL, which TanStack Query uses as the cache key: going back restores the previous results instantly.

### Homepage blocks

- `GET /api/homepage` returns the active blocks from the `homepage_blocks` table, in their `position` order. Each block then loads its own content from its own endpoint (`/api/blocks/banners`, `/bestsellers`, `/deals`, `/new-releases`), so a slow or failing block doesn't hold up the others.
- The frontend has no block content of its own: reordering or switching off a block is a change in the database only. A block type the frontend doesn't know is skipped instead of breaking the page.

### Checkout and keys ([`CheckoutService.php`](backend/app/Checkout/CheckoutService.php), [`OrderPaymentService.php`](backend/app/Checkout/OrderPaymentService.php))

1. **Checkout** (`POST /api/checkout`) runs in one database transaction:
   - A per-user lock (`pg_advisory_xact_lock`) means one checkout per user at a time.
   - The cart is re-checked against current prices and stock. If anything changed, nothing is charged: the API answers `409` with a list of the changes, and the cart page shows them.
   - The keys are taken with `SELECT … FOR UPDATE SKIP LOCKED` and held for 15 minutes. Two buyers checking out the last key at the same moment can't both get it; a test runs exactly that with two database connections.
   - The request carries an `Idempotency-Key` header. Sending the same request again (a double click, or a retry after a lost connection) returns the same order instead of creating a second one. Reusing the key for a different cart is refused (`422`).
2. **Payment** (`POST /api/orders/{id}/pay`) locks the order row, so five quick clicks on "Pay" charge once. It goes through the `PaymentProvider` interface; the [`FakePaymentProvider`](backend/app/Payments/FakePaymentProvider.php) succeeds or fails depending on the test result you picked.
   - On success the order is marked fulfilled, the keys are marked sold and the cart is emptied.
   - On failure the order is marked failed and its keys go straight back on sale.
3. **Keys** are stored encrypted with the server's `APP_KEY` and only appear in the API response for the order's owner (anyone else gets `403`), sent with `Cache-Control: no-store`.

### Frontend

- **Server data** goes through TanStack Query. A request that fails because of the server or the network is retried; a `4xx` answer isn't, so a missing product shows its message at once.
- **Every page has loading, empty and error states.** Errors name the cause: no connection, a server problem, or something you can fix. An error page catches crashes, and after a new deploy it tells you to reload instead of failing.
- **Accessibility:**
  - Every text colour meets the WCAG AA contrast ratio of 4.5:1 or more; a test reads the colours from the theme and fails if one drops below.
  - A "Skip to content" link, a visible focus outline for keyboard users, and labelled controls throughout.
- **Performance:** each page except the homepage is loaded only when it's opened, below-the-fold images load lazily, and space is reserved for content that loads later, so the page doesn't jump.

### Security

- **Login tokens:** Sanctum, one per login, revoked at logout. Login allows 5 attempts per minute per email and IP.
- **CORS:** the API only accepts requests from the live site's address.
- **Security headers** on the frontend ([`vercel.json`](frontend/vercel.json)):
  - A Content-Security-Policy: scripts, styles and fonts only from the site itself, images also from Steam's image server, and requests only to the site and the API. Injected code couldn't load outside scripts or send the token to another site.
  - Also `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and a `Permissions-Policy`.

## API

All endpoints are under `https://eneba-api-ooj5.onrender.com/api` and return JSON. 🔒 = needs a login token (`Authorization: Bearer …`).

| Method | Endpoint                 | What it does                                                          |
| ------ | ------------------------ | --------------------------------------------------------------------- |
| GET    | `/health`                | Server and database status                                            |
| GET    | `/products`              | Catalogue: search (`q`), filters, sort, pagination, filter counts     |
| GET    | `/products/{slug}`       | One product with all its offers                                       |
| GET    | `/filters`               | Filter options (platforms, types, genres, regions, price range)       |
| GET    | `/search/suggest`        | Suggestions while typing                                              |
| GET    | `/homepage`              | Which blocks to show, in order                                        |
| GET    | `/blocks/banners`        | Banner block                                                          |
| GET    | `/blocks/bestsellers`    | Bestsellers block                                                     |
| GET    | `/blocks/deals`          | Top deals block                                                       |
| GET    | `/blocks/new-releases`   | New releases block                                                    |
| POST   | `/auth/register`         | Create an account (returns a token)                                   |
| POST   | `/auth/login`            | Log in (returns a token)                                              |
| POST   | `/auth/logout` 🔒        | Revoke the current token                                              |
| GET    | `/auth/me` 🔒            | The logged-in user                                                    |
| GET    | `/cart` 🔒               | The account's cart, with current prices and stock                     |
| PUT    | `/cart/items/{offer}` 🔒 | Set the quantity of an offer in the cart                              |
| DELETE | `/cart/items/{offer}` 🔒 | Remove an offer from the cart                                         |
| POST   | `/cart/merge` 🔒         | Merge the guest cart into the account's cart after login              |
| POST   | `/checkout` 🔒           | Create an order and hold its keys (needs an `Idempotency-Key` header) |
| POST   | `/orders/{id}/pay` 🔒    | Pay for an order with a test payment result                           |
| GET    | `/orders` 🔒             | Order history                                                         |
| GET    | `/orders/{id}` 🔒        | One order, with its keys once paid                                    |

## Tests and CI

- **Backend:** 106 PHPUnit feature tests against a real Postgres database. They cover:
  - search: typos, partial names, filters, filter counts and sorting;
  - checkout: two buyers racing for the last key, price and stock changes, a repeated checkout returning the same order, failed payments releasing keys, expired holds;
  - auth and authorization: `401` without a login, `403` on someone else's order;
  - the homepage layout following the database.
- **Frontend:** 162 Vitest + React Testing Library tests, covering pages, the cart and login flows, error states, the theme's colour contrast and more.
- **GitHub Actions** runs on every push:
  - **backend:** PHPUnit in a random order, with the order's seed printed so any failure can be replayed exactly, plus a check that no debug output was left in the code;
  - **frontend:** type check, lint, tests and the production build;
  - **docker:** builds the production image, starts it the way Render does (migrations, seeding, web server) and checks `/api/health` reports a seeded catalogue.

## Run it locally

Requirements: PHP 8.6 with Composer, Node 24 or newer, and PostgreSQL 17 with two databases, `eneba` and `eneba_test`.

```sh
# API: http://localhost:8000
cd backend
composer install
cp .env.example .env       # then set DB_USERNAME (and DB_PASSWORD) for your local Postgres
php artisan key:generate
php artisan migrate --seed # creates the tables, the catalogue and the demo account
php artisan serve

# Frontend: http://localhost:5173 (in a second terminal)
cd frontend
npm install
cp .env.example .env.local # points the app at http://localhost:8000
npm run dev
```

Tests:

```sh
cd backend && php artisan test   # uses the eneba_test database
cd frontend && npm test
```

**Repo layout:**

- `backend/`: Laravel API, Dockerfile and container start script.
- `frontend/`: React app and `vercel.json` (address rewrites, security headers).
- `docs/`: the build plan, the progress log and the full AI chat history.
- `render.yaml`: the Render service definition.

## How I used AI

I built this with Claude Code (Claude Opus 5.5) as a pair programmer. The full conversation, every prompt and every answer, is in [`docs/ai-log/`](docs/ai-log/); the progress log with each phase's decisions and problems is [`docs/Claude-log.md`](docs/Claude-log.md).

**How I worked with it:**

- I wrote a first build plan myself and asked Claude to review it against the assignment before any code was written. We settled the stack, the two deep areas and what to leave out, and I kept the plan as the reference for every phase.
- **Nothing was built without my OK.** For each phase Claude proposed concrete steps; I approved, changed or rejected them, and only then did it write code. Each working step was tested and committed separately.
- **Claude wrote most of the code, the tests and the deploy setup.** I made the product and scope decisions and reviewed the changes. I tested the live site myself on a laptop and a phone, including a full purchase after the final deploy.
- I set rules for safety, because the chat log is public:
  - never print passwords, tokens or connection strings;
  - never touch the production database without asking;
  - never run destructive commands outside the test database.

**Where I corrected it or changed its plan:**

- It wanted to open eneba.com with an automated browser to compare styles. I said no: I took reference screenshots myself, and the styling follows Eneba's layout and feel without copying its logo, images or branding.
- I asked for 44 px tap targets instead of the 40 px it proposed.
- I made it test the security headers on a preview deployment before they went to production.
- I decided to keep the demo account's orders, so reviewers see a real order history.
- I refused to allow every `.vercel.app` address in the API's CORS settings and kept it to one exact address.
- I asked for the temporary preview address to be removed from the API's allowed sites once the final version was live.
- I asked for every piece of console code to be explained before I pasted it into my browser.

**Where the AI was wrong:** the progress log has a "Lessons learned" section for every bug and mistake, each with the safeguard added afterwards. Some examples:

- A checkout bug where the database clock and the app clock were in different time zones, so new 15-minute key holds looked expired at once (caught by a test).
- It ran a database reset meant for the test database against the development database, because a settings file was missing. The fix was a guard that refuses destructive commands unless the database name ends in `_test`.
- The product page was 632 px wide on phones because of a CSS grid detail. Reading the code didn't catch it; measuring the page in a browser did.
- Error text was too low-contrast to read comfortably, which came to light only when contrast was calculated instead of judged by eye.
- It left debug output in a test, and it once printed a (local, immediately revoked) login token into the chat log. Both now have safeguards in CI or in the workflow.

## Known limitations

- **Cold starts:** the free API server sleeps after about 15 minutes idle, and the first request then takes 30–60 seconds. The site shows a message while it waits.
- **The login token is kept in `localStorage`,** where a script injected into the page could read it. Cookies would avoid that, but they don't work across the two hosting sites (see [Architecture](#architecture)). The Content-Security-Policy limits the risk: injected code can't load outside scripts or send data anywhere except the API.
- **Payments are simulated:** no card details are asked for, and you choose the result. The `PaymentProvider` interface is where a real provider would go.
- **Keys are made up,** generated by the seeder.
- **Preview deployments can't use the API,** because the API only accepts requests from the live site. Branch previews were allowed temporarily for testing, then removed again.
- **No email:** no verification, no password reset, no order confirmation emails.
- **Prices are in euros only,** and there is no VAT or region-based pricing.

## Credits

- Game names, descriptions, genres, release dates, prices and images come from Steam's public store data; all trademarks belong to their owners. Images are loaded from Steam's servers, not copied into this repo.
- The look is inspired by eneba.com's layout and colours; the logo, name and content are this project's own. This is a demo project for the Eneba internship, not affiliated with Eneba.
- Font: Metropolis by Chris Simpson (public domain, Unlicense), via Fontsource.
