import type { Bot } from 'grammy';
import { isAdminUser, safeAnswerCallback, safeEditOrReply } from '../../shared/telegram.ts';
import type { AppConfig } from '../../shared/types.ts';
import type { ApplicationRepository } from './application-repository.ts';
import {
  buildHomeKeyboard,
  buildHomeText,
  buildMyApplicationsKeyboard,
  buildMyApplicationsText,
  buildVacancyDetailKeyboard,
  buildVacancyDetailText,
  buildVacancyListKeyboard,
  buildVacancyListText,
} from './candidate-views.ts';
import type { HrStateRepository } from './repository.ts';
import type { VacancyRepository } from './vacancy-repository.ts';

export interface CandidateHandlerDeps {
  config: AppConfig;
  stateRepo: HrStateRepository;
  vacancyRepo: VacancyRepository;
  appRepo: ApplicationRepository;
}

export function registerCandidateHandlers(bot: Bot, deps: CandidateHandlerDeps): void {
  const { config, stateRepo, vacancyRepo, appRepo } = deps;

  bot.command('start', async (ctx) => {
    const userId = ctx.from?.id;
    if (userId) await stateRepo.clearSession(userId);
    const isAdmin = isAdminUser(userId, config.adminIds);
    await ctx.reply(buildHomeText(config.companyName, isAdmin), {
      parse_mode: 'HTML',
      reply_markup: buildHomeKeyboard(isAdmin),
    });
  });

  bot.command('cancel', async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    await stateRepo.clearSession(userId);
    const isAdmin = isAdminUser(userId, config.adminIds);
    await ctx.reply('Дію скасовано. Ви повернулися на головне меню.', {
      reply_markup: buildHomeKeyboard(isAdmin),
    });
  });

  bot.callbackQuery('home', async (ctx) => {
    await safeAnswerCallback(ctx);
    const userId = ctx.from?.id;
    if (userId) await stateRepo.clearSession(userId);
    const isAdmin = isAdminUser(userId, config.adminIds);
    await safeEditOrReply(ctx, buildHomeText(config.companyName, isAdmin), {
      parse_mode: 'HTML',
      reply_markup: buildHomeKeyboard(isAdmin),
    });
  });

  bot.callbackQuery('vac:list', async (ctx) => {
    await safeAnswerCallback(ctx);
    const vacancies = await vacancyRepo.listActive();
    await safeEditOrReply(ctx, buildVacancyListText(vacancies, config.companyName), {
      parse_mode: 'HTML',
      reply_markup: buildVacancyListKeyboard(vacancies),
    });
  });

  bot.callbackQuery(/^vac:view:(\d+)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const id = Number(ctx.match[1]);
    const vacancy = await vacancyRepo.getById(id);
    if (!vacancy || !vacancy.is_active) {
      await safeEditOrReply(ctx, 'Ця вакансія наразі недоступна.', {
        reply_markup: buildHomeKeyboard(isAdminUser(ctx.from?.id, config.adminIds)),
      });
      return;
    }
    await safeEditOrReply(ctx, buildVacancyDetailText(vacancy), {
      parse_mode: 'HTML',
      reply_markup: buildVacancyDetailKeyboard(vacancy.id),
    });
  });

  bot.callbackQuery('my:apps', async (ctx) => {
    await safeAnswerCallback(ctx);
    const userId = ctx.from?.id;
    if (!userId) return;
    const apps = await appRepo.listByUser(userId);
    await safeEditOrReply(ctx, buildMyApplicationsText(apps, config.timeZone), {
      parse_mode: 'HTML',
      reply_markup: buildMyApplicationsKeyboard(),
    });
  });

  bot.callbackQuery(/^apply:start:(\d+)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const userId = ctx.from?.id;
    if (!userId) return;
    const vacancyId = Number(ctx.match[1]);
    const vacancy = await vacancyRepo.getById(vacancyId);
    if (!vacancy || !vacancy.is_active) {
      await safeAnswerCallback(ctx, { text: 'Вакансія вже закрита.', show_alert: true });
      return;
    }
    await stateRepo.saveSession(
      userId,
      'apply',
      'full_name',
      { vacancyId: vacancy.id, vacancyTitle: vacancy.title },
      config.sessionTtlMs,
    );
    await ctx.reply(
      `📝 <b>Відгук на вакансію:</b> ${vacancy.title}\n\nКрок 1/5: Введіть ваше <b>імʼя та прізвище</b>.\n<i>(Скасувати: /cancel)</i>`,
      { parse_mode: 'HTML' },
    );
  });
}
