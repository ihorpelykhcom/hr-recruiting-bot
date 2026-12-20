import type { ExecutionContext } from '@cloudflare/workers-types';
import { webhookCallback, type Bot } from 'grammy';
import { loadConfig } from '../config/env.ts';
import { constantTimeEqual } from '../shared/crypto.ts';
import type { AppConfig, Env, WaitUntilFn } from '../shared/types.ts';
import { createBot } from './create-bot.ts';

let cachedBotInfo: Bot['botInfo'] | null = null;
let cachedBotToken: string | null = null;

function configurationForRequest(env: Env): AppConfig | null {
  try {
    return loadConfig(env);
  } catch (error) {
    console.error(JSON.stringify({
      event: 'worker_configuration_error',
      error: error instanceof Error ? error.message : String(error),
    }));
    return null;
  }
}

function getWaitUntil(executionCtx?: ExecutionContext): WaitUntilFn | undefined {
  return typeof executionCtx?.waitUntil === 'function'
    ? (promise) => executionCtx.waitUntil(promise)
    : undefined;
}

export async function handleTelegramWebhook(
  request: Request,
  env: Env,
  executionCtx?: ExecutionContext,
): Promise<Response> {
  const config = configurationForRequest(env);
  if (!config) return new Response('Worker is not configured', { status: 503 });

  const supplied = request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
  if (!(await constantTimeEqual(config.webhookSecret, supplied))) {
    return new Response('Unauthorized', { status: 401 });
  }

  const botInfo = cachedBotToken === config.botToken ? cachedBotInfo : null;
  const { bot } = createBot(config, { botInfo, waitUntil: getWaitUntil(executionCtx) });

  try {
    if (!botInfo) {
      await bot.init();
      cachedBotInfo = bot.botInfo;
      cachedBotToken = config.botToken;
    }
    return await webhookCallback(bot, 'cloudflare-mod')(request);
  } catch (error) {
    console.error(JSON.stringify({
      event: 'webhook_handler_failed',
      error: error instanceof Error ? error.message : String(error),
    }));
    return new Response('Internal server error', { status: 500 });
  }
}
