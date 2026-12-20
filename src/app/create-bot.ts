import { Bot } from 'grammy';
import { isAdminUser } from '../shared/telegram.ts';
import type { AppConfig, WaitUntilFn } from '../shared/types.ts';
import { handleAdminSessionMessage, registerAdminActionHandlers } from '../features/hr/admin-actions.ts';
import { registerAdminHandlers } from '../features/hr/admin-handlers.ts';
import { ApplicationRepository } from '../features/hr/application-repository.ts';
import { registerCandidateHandlers } from '../features/hr/candidate-handlers.ts';
import { HrStateRepository } from '../features/hr/repository.ts';
import { VacancyRepository } from '../features/hr/vacancy-repository.ts';
import {
  handleApplyStepMessage,
  registerApplySkipCallback,
  type ApplySessionPayload,
} from '../features/hr/wizard-handlers.ts';

export interface CreateBotOptions {
  botInfo?: Bot['botInfo'] | null;
  waitUntil?: WaitUntilFn;
}

export function createBot(config: AppConfig, options: CreateBotOptions = {}) {
  const bot = new Bot(config.botToken, options.botInfo ? { botInfo: options.botInfo } : undefined);
  const stateRepo = new HrStateRepository(config.db);
  const vacancyRepo = new VacancyRepository(config.db);
  const appRepo = new ApplicationRepository(config.db);

  bot.catch((err) => {
    console.error(JSON.stringify({
      event: 'bot_error',
      updateId: err.ctx.update?.update_id,
      error: err.error instanceof Error ? err.error.message : String(err.error),
    }));
  });

  bot.use(async (ctx, next) => {
    if (ctx.chat && ctx.chat.type !== 'private') return;
    const updateId = ctx.update?.update_id;
    if (typeof updateId === 'number') {
      const claimed = await stateRepo.claimUpdate(updateId);
      if (!claimed) return;
    }
    await next();
  });

  registerCandidateHandlers(bot, { config, stateRepo, vacancyRepo, appRepo });
  registerApplySkipCallback(bot, { config, stateRepo, vacancyRepo, appRepo, waitUntil: options.waitUntil });
  registerAdminHandlers(bot, { config, stateRepo, appRepo });
  registerAdminActionHandlers(bot, { config, stateRepo, vacancyRepo, appRepo });

  bot.on(['message:text', 'message:document'], async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const text = ctx.message?.text?.trim() ?? '';
    if (text.startsWith('/')) return;

    const session = await stateRepo.getSession<Record<string, unknown>>(userId);
    if (!session) return;

    if (session.mode === 'apply') {
      await handleApplyStepMessage(
        ctx,
        bot,
        { config, stateRepo, vacancyRepo, appRepo, waitUntil: options.waitUntil },
        userId,
        session.step,
        session.payload as ApplySessionPayload,
      );
      return;
    }

    if (isAdminUser(userId, config.adminIds)) {
      await handleAdminSessionMessage(
        ctx,
        bot,
        { config, stateRepo, vacancyRepo, appRepo },
        userId,
        session.mode,
        session.step,
        session.payload,
      );
    }
  });

  return { bot, stateRepo, vacancyRepo, appRepo };
}
