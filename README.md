# Hisabdar

Business ledger and accounting application for small businesses.

## Architecture

```text
Browser
  │
  ├── Vite + React static frontend (Vercel)
  │       │ relative /api requests
  │
  └── Node.js serverless API (/api/* → api/index.js)
          │
          └── MongoDB Atlas
```

The frontend and API share the same Vercel origin in production. API requests therefore use `/api` and do not expose database or AI credentials to the browser.

## Environment variables

Set these in Vercel Project Settings → Environment Variables. Do not commit their values.

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB Atlas connection string. Allow Vercel network access in Atlas. |
| `JWT_SECRET` | Yes | Random secret with at least 32 characters. |
| `RESEND_API_KEY` | For password reset | Server-only Resend sending key. |
| `EMAIL_FROM` | For password reset | A sender on a verified domain, e.g. Hisabdar <accounts@example.com>. |
| `GEMINI_API_KEY` | No | Enables server-side AI reminders and insights. |
| `CORS_ORIGIN` | Local/separate origin only | Comma-separated browser origins allowed to call the API. Same-origin Vercel use does not need it. |
| `TRUST_PROXY` | Optional | Set `true` only when running behind a trusted reverse proxy. |

Use distinct Atlas databases and JWT secrets for Preview and Production. Vercel Firewall should provide production edge rate limiting; the API's login limiter is instance-local and is only a secondary safeguard.

## Run locally

Use Node.js 22.18+ and MongoDB Atlas or a local replica set. Linked ledger writes use transactions. Standalone MongoDB does not support these writes. See [the design system and accounting rules](docs/design-system.md). Run node --test ledger.test.mjs from frontend for the ledger checks.

```bash
cd backend && npm install
cd ..
cd frontend && npm install && npm run dev
```

In a second terminal, start the API:

```bash
API_PORT=4000 MONGO_URI="mongodb+srv://..." JWT_SECRET="a-random-secret-with-at-least-32-characters" node api/local-server.js
```

Open http://localhost:3000. Vite proxies /api to port 4000. For direct cross-origin calls, set CORS_ORIGIN to the exact frontend origin.

## Deploy to Vercel

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the GitHub repository. Keep the repository root as the project root.
3. Add `MONGO_URI` and `JWT_SECRET` for Production and Preview. Add optional `GEMINI_API_KEY` only if AI assistance is wanted.
4. In MongoDB Atlas, permit connections from Vercel and create separate databases/users for preview and production.
5. Deploy. Vercel builds `frontend/dist` and exposes the Node function at `/api/*` automatically.

GitHub Actions runs tests, type checks, production build, and dependency audits on pull requests and `main`. Vercel Git integration creates previews from branches and production deployments from `main`.

## Validate a deployment

```bash
curl -i https://your-project.vercel.app/api/health
```

Expect `200 {"status":"ok"}` when Atlas responds and 503 when unavailable. Create an account, add a customer and reload. Locally stop the API and refresh while signed in. Confirm the retry panel appears without demo records. Restart the API and retry.

## Checks

```bash
npm test --prefix backend
npm exec --prefix frontend -- tsc --noEmit -p frontend/tsconfig.json
npm run build --prefix frontend
```

## Transactional email

See [email setup, delivery policies and simulated testing](docs/transactional-email.md). Verify your account under Settings to send customer emails and reports.

## Password recovery

Set both mail variables in Vercel Production and redeploy. Without them, code requests return 503. Verify delivery to a controlled account. Codes expire after ten minutes and five attempts. New codes replace old ones after a 60-second cooldown. Account limits are stored in MongoDB. The extra IP limiter is instance-local. Configure edge limits for both recovery routes in Vercel Firewall. Successful reset revokes earlier sessions on their next API request. Monitor the server log for Recovery email delivery failed and check Resend delivery events.
