import type { AppConfig, Env } from '../shared/types.ts';

const DEFAULT_AI_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_AI_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const DEFAULT_COMPANY_NAME = 'TalentFlow HR';
const DEFAULT_TIME_ZONE = 'Europe/Kyiv';
const DEFAULT_AI_COOLDOWN_MS = 15_000;
const DEFAULT_SESSION_TTL_MS = 60 * 60 * 1000;

function parseAdminIds(raw: string | undefined): number[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(/[,\s]+/)
        .map((part) => Number(part.trim()))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  );
}

export function loadConfig(env: Env): AppConfig {
  const botToken = env.BOT_TOKEN?.trim() ?? '';
  const webhookSecret = env.WEBHOOK_SECRET?.trim() ?? '';
  if (!env.DB) throw new Error('Missing D1 binding: DB');
  if (!botToken) throw new Error('Missing required secret: BOT_TOKEN');
  if (!webhookSecret) throw new Error('Missing required secret: WEBHOOK_SECRET');

  const rawWebhook = env.RECRUITER_WEBHOOK_URL?.trim() ?? '';

  return {
    db: env.DB,
    botToken,
    webhookSecret,
    backendApiUrl: (env.BACKEND_API_URL?.trim() || '').replace(/\/+$/, ''),
    internalApiSecret: env.INTERNAL_API_SECRET?.trim() || '',
    nvidiaApiKey: env.NVIDIA_API_KEY?.trim() || null,
    aiBaseUrl: (env.AI_BASE_URL?.trim() || DEFAULT_AI_BASE_URL).replace(/\/+$/, ''),
    aiModel: env.AI_MODEL?.trim() || DEFAULT_AI_MODEL,
    companyName: env.COMPANY_NAME?.trim() || DEFAULT_COMPANY_NAME,
    adminIds: parseAdminIds(env.ADMIN_IDS),
    timeZone: env.TIME_ZONE?.trim() || DEFAULT_TIME_ZONE,
    recruiterWebhookUrl: rawWebhook || null,
    aiCooldownMs: DEFAULT_AI_COOLDOWN_MS,
    sessionTtlMs: DEFAULT_SESSION_TTL_MS,
  };
}
