# HR Recruiting Bot

Automated recruiting Telegram bot with vacancy catalog, candidate application wizard, AI resume scoring, and recruiter pipeline on Cloudflare Workers + D1.

## Features

- Open vacancies catalog with format, salary range, skills, and test task prompt
- Multi-step application wizard (contact, experience, text or PDF/DOC/DOCX resume, test task)
- AI resume screening (`0–100` score, strengths, risks, recommendation) with deterministic fallback scorer
- Instant recruiter handoff card with 1-click status transitions (`interview`, `offer`, `rejected`)
- Admin funnel stats, paginated applications list, vacancy CRUD, and formula-safe CSV export
- Optional outbound webhook forwarding for Notion / Make / Google Sheets

## Tech Stack

- **Runtime:** Cloudflare Workers (`compatibilityDate: 2026-12-06`)
- **Language:** Strict TypeScript (`<= 200` lines per source module)
- **Bot Framework:** [grammY](https://grammy.dev/)
- **Database:** Cloudflare D1 (parameterized SQL)
- **Tests:** Node.js native test runner (`node --test`)
- **CI:** GitHub Actions (`.github/workflows/ci.yml`)

## Architecture

```text
src/
├── app
│   ├── create-bot.ts
│   └── webhook.ts
├── config
│   └── env.ts
├── features
│   ├── ai
│   │   └── screener.ts
│   └── hr
│       ├── admin-actions.ts
│       ├── admin-handlers.ts
│       ├── admin-views.ts
│       ├── application-repository.ts
│       ├── candidate-handlers.ts
│       ├── candidate-views.ts
│       ├── csv.ts
│       ├── recruiter-notify.ts
│       ├── repository.ts
│       ├── status.ts
│       ├── vacancy-repository.ts
│       ├── webhook-forwarder.ts
│       └── wizard-handlers.ts
├── shared
│   ├── crypto.ts
│   ├── html.ts
│   ├── security.ts
│   ├── telegram.ts
│   ├── time.ts
│   └── types.ts
└── index.ts
```

## Environment Variables & Secrets

Copy `.dev.vars.example` to `.dev.vars` for local development. **Never commit `.dev.vars` or real tokens.**

| Name | Type | Description |
|---|---|---|
| `BOT_TOKEN` | Secret | Required secret configured via Cloudflare Dashboard / `cf deploy --secrets-file` |
| `WEBHOOK_SECRET` | Secret | Required secret configured via Cloudflare Dashboard / `cf deploy --secrets-file` |
| `NVIDIA_API_KEY` | Secret | Required secret configured via Cloudflare Dashboard / `cf deploy --secrets-file` |
| `BOT_ID` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `PUBLIC_URL` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `AI_BASE_URL` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `AI_MODEL` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `COMPANY_NAME` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `ADMIN_IDS` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `TIME_ZONE` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |

## Quick Start

**Prerequisites:** Node.js >= 22.18 and a Cloudflare account.

```bash
npm install
cp .dev.vars.example .dev.vars
# Fill in your secrets in .dev.vars
npm run typecheck
npm test
npm run dev
```

## Database Migrations

Migrations are stored in `migrations/`:

- `migrations/7000_hr_recruiting.sql`

Replace `YOUR_D1_DATABASE_ID` in `cloudflare.config.ts` and `package.json` (or configure the `DB` binding in the Cloudflare Dashboard), then run:

```bash
npm run db:migrate:local
npm run db:migrate:remote
```

## Deployment & Webhook

Deploy via Cloudflare Workers (Dashboard GitHub integration or CLI):

```bash
npx cf deploy --secrets-file .dev.vars
```

Register your Telegram webhook using **your own** deployed Worker URL:

```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<YOUR_WORKER_DOMAIN>/webhook","secret_token":"<WEBHOOK_SECRET>"}'
```

Health check endpoint:

```text
GET https://<YOUR_WORKER_DOMAIN>/health
```

Returns `200 OK` with `{"ok": true, "botId": "...", "db": "ok", "timestamp": "..."}` (or `503` if D1 is unreachable).

## Testing

Unit tests (`tests/hr.test.ts`):

```bash
npm test
```

## License

[MIT](./LICENSE)
