# Eneba Marketplace (internship assignment)

A digital game key marketplace in the style of eneba.com — React + TypeScript frontend, Laravel REST API, PostgreSQL.

> Work in progress. Full README (live URL, demo account, architecture, scope decisions, AI usage) comes at the end of the project.

## Structure

| Folder      | What                                                        |
| ----------- | ----------------------------------------------------------- |
| `backend/`  | Laravel 13 API (PHP 8.6), Sanctum token auth, Dockerfile for Render |
| `frontend/` | Vite + React + TypeScript, React Router, TanStack Query, Tailwind |
| `docs/`     | Build plan, progress log, exported AI chat transcripts      |

Hosting: frontend on Vercel, API on Render (Docker, free tier), database on Neon.

## Run locally

Requirements: PHP 8.6 + Composer, Node 24+, PostgreSQL 17 with databases `eneba` and `eneba_test`.

```sh
# backend — http://localhost:8000
cd backend
composer install
cp .env.example .env   # then set DB_USERNAME to your local Postgres user
php artisan key:generate
php artisan migrate
php artisan serve

# frontend — http://localhost:5173
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Tests: `cd backend && php artisan test`
