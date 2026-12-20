# TalentFlow HR — Recruiting Telegram Bot

Production-grade HR & recruiting Telegram bot (`@ihorp_hr_bot`) built by **ihorpelykh** using **grammY**, **Cloudflare Workers**, **Cloudflare D1**, and **NVIDIA NIM** (with deterministic keyword-matching fallback scorer).

## Features
- **Candidate flow**: `/start`, open vacancies catalog, 5-step application wizard (1h TTL + `/cancel`), resume as text or PDF/DOC/DOCX upload (`file_id`), optional test task answer/link (`https://`), `"Мої заявки"`.
- **AI resume screening**: calls NVIDIA OpenAI-compatible API with strict JSON output (`score`, `summary`, `strengths`, `risks`, `recommendation`) and falls back seamlessly if unavailable. Per-user AI cooldown prevents abuse.
- **Instant recruiter handoff**: structured card with AI score badge, strengths/risks, attached resume document, and 1-click action buttons (`На інтервʼю`, `Оффер`, `Відмовити`, `Написати`).
- **Recruiter admin panel (`/admin`)**: funnel stats, filtered & paginated applications list (by newest or AI score), status transition validation + candidate notifications, internal notes, direct reply, vacancies CRUD, formula-safe CSV export (`InputFile`), optional `RECRUITER_WEBHOOK_URL` JSON lead forwarder.

## Setup
```bash
npm install --no-audit --no-fund
cp .dev.vars.example .dev.vars
# Fill BOT_TOKEN, WEBHOOK_SECRET, NVIDIA_API_KEY, ADMIN_IDS
```

## BotFather
- Bot username: `@ihorp_hr_bot`
- Recommended commands:
  - `start` — Відкрити меню вакансій
  - `cancel` — Скасувати поточну дію
  - `admin` — Панель рекрутера

## Database Migration
```bash
npm run db:migrate:local
npm run db:migrate:remote
```

## Verification & Deploy
```bash
npm run typecheck
npm test
npm run deploy
```

Set the Telegram webhook after deploy:
```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -d "url=https://<your-worker-url>/webhook" \
  -d "secret_token=<WEBHOOK_SECRET>"
```
