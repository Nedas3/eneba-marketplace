# Frontend

The React + TypeScript app of the playkeys marketplace (Vite, React Router, TanStack Query, Tailwind CSS).

See the [main README](../README.md) for what the project is, how it works, and how to run it locally.

```sh
npm install
cp .env.example .env.local   # API address, http://localhost:8000 by default
npm run dev                  # http://localhost:5173
npm test                     # Vitest + React Testing Library
npm run lint                 # oxlint
npm run build                # type check and production build
```

`vercel.json` holds the hosting rules: every address goes to the app, plus the security headers.
