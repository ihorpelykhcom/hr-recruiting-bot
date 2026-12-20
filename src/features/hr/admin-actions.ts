import type { Bot, Context } from 'grammy';
import { escapeHtml } from '../../shared/html.ts';
import { isAdminUser, safeAnswerCallback, safeEditOrReply } from '../../shared/telegram.ts';
import type { AppConfig, WorkFormat } from '../../shared/types.ts';
import {
  buildAdminVacanciesKeyboard,
  buildAdminVacanciesText,
  buildCandidateActionKeyboard,
  buildCandidateDetailText,
} from './admin-views.ts';
import type { ApplicationRepository } from './application-repository.ts';
import type { HrStateRepository } from './repository.ts';
import type { VacancyRepository } from './vacancy-repository.ts';

export interface AdminActionDeps {
  config: AppConfig;
  stateRepo: HrStateRepository;
  vacancyRepo: VacancyRepository;
  appRepo: ApplicationRepository;
}

export function registerAdminActionHandlers(bot: Bot, deps: AdminActionDeps): void {
  const { config, stateRepo, vacancyRepo, appRepo } = deps;
  const isAdm = (uid: number | undefined): boolean => isAdminUser(uid, config.adminIds);

  bot.callbackQuery(/^adm:note:(\d+)$/, async (ctx) => {
    if (!isAdm(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    await safeAnswerCallback(ctx);
    const appId = Number(ctx.match[1]);
    await stateRepo.saveSession(ctx.from!.id, 'admin_note', 'text', { appId }, config.sessionTtlMs);
    await ctx.reply(`🗒 Введіть внутрішню нотатку для заявки #${appId} (скасувати: /cancel):`);
  });

  bot.callbackQuery(/^adm:reply:(\d+)$/, async (ctx) => {
    if (!isAdm(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    await safeAnswerCallback(ctx);
    const appId = Number(ctx.match[1]);
    await stateRepo.saveSession(ctx.from!.id, 'admin_reply', 'text', { appId }, config.sessionTtlMs);
    await ctx.reply(`✉️ Введіть повідомлення для кандидата по заявці #${appId} (скасувати: /cancel):`);
  });

  bot.callbackQuery('adm:vacs', async (ctx) => {
    if (!isAdm(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    await safeAnswerCallback(ctx);
    const list = await vacancyRepo.listAll();
    await safeEditOrReply(ctx, buildAdminVacanciesText(list), {
      parse_mode: 'HTML',
      reply_markup: buildAdminVacanciesKeyboard(list),
    });
  });

  bot.callbackQuery(/^adm:vtog:(\d+)$/, async (ctx) => {
    if (!isAdm(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    const id = Number(ctx.match[1]);
    const toggled = await vacancyRepo.toggleActive(id);
    await safeAnswerCallback(ctx, {
      text: toggled ? (toggled.is_active ? 'Вакансію активовано' : 'Вакансію приховано') : 'Не знайдено',
    });
    const list = await vacancyRepo.listAll();
    await safeEditOrReply(ctx, buildAdminVacanciesText(list), {
      parse_mode: 'HTML',
      reply_markup: buildAdminVacanciesKeyboard(list),
    });
  });

  bot.callbackQuery('adm:vadd', async (ctx) => {
    if (!isAdm(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    await safeAnswerCallback(ctx);
    await stateRepo.saveSession(ctx.from!.id, 'admin_vacancy', 'title', {}, config.sessionTtlMs);
    await ctx.reply('➕ Нова вакансія (1/5): Введіть <b>назву вакансії</b> (скасувати: /cancel):', {
      parse_mode: 'HTML',
    });
  });
}

export async function handleAdminSessionMessage(
  ctx: Context,
  bot: Bot,
  deps: AdminActionDeps,
  userId: number,
  mode: string,
  step: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  const text = ctx.message?.text?.trim() ?? '';
  if (!text) return false;

  if (mode === 'admin_note') {
    const appId = Number(payload.appId);
    await deps.appRepo.updateNote(appId, text.slice(0, 1000));
    await deps.stateRepo.clearSession(userId);
    const updated = await deps.appRepo.getById(appId);
    await ctx.reply(`✅ Нотатку збережено для заявки #${appId}.`);
    if (updated) {
      await ctx.reply(buildCandidateDetailText(updated, deps.config.timeZone), {
        parse_mode: 'HTML',
        reply_markup: buildCandidateActionKeyboard(updated.id),
      });
    }
    return true;
  }

  if (mode === 'admin_reply') {
    const appId = Number(payload.appId);
    const app = await deps.appRepo.getById(appId);
    await deps.stateRepo.clearSession(userId);
    if (!app) {
      await ctx.reply('Заявку не знайдено.');
      return true;
    }
    try {
      await bot.api.sendMessage(
        app.user_id,
        `💬 <b>Повідомлення від рекрутера (${escapeHtml(deps.config.companyName)})</b>\nЗаявка #${app.id}:\n\n${escapeHtml(text.slice(0, 2000))}`,
        { parse_mode: 'HTML' },
      );
      await ctx.reply(`✅ Повідомлення надіслано кандидату ${app.full_name}.`);
    } catch {
      await ctx.reply('⚠️ Не вдалося доставити повідомлення (можливо, кандидат заблокував бота).');
    }
    return true;
  }

  if (mode === 'admin_vacancy') {
    if (step === 'title') {
      await deps.stateRepo.saveSession(userId, 'admin_vacancy', 'format', { title: text.slice(0, 120) }, deps.config.sessionTtlMs);
      await ctx.reply('2/5: Введіть формат роботи: <code>remote</code>, <code>hybrid</code> або <code>office</code>:', { parse_mode: 'HTML' });
      return true;
    }
    if (step === 'format') {
      const normalized = text.toLowerCase();
      const workFormat: WorkFormat = normalized === 'office' ? 'office' : normalized === 'hybrid' ? 'hybrid' : 'remote';
      await deps.stateRepo.saveSession(userId, 'admin_vacancy', 'salary', { ...payload, workFormat }, deps.config.sessionTtlMs);
      await ctx.reply('3/5: Вкажіть зарплатну вилку (наприклад, <code>$2 000 – $3 000</code>):', { parse_mode: 'HTML' });
      return true;
    }
    if (step === 'salary') {
      await deps.stateRepo.saveSession(userId, 'admin_vacancy', 'skills', { ...payload, salaryRange: text.slice(0, 80) }, deps.config.sessionTtlMs);
      await ctx.reply('4/5: Перелічіть ключові навички через кому:');
      return true;
    }
    if (step === 'skills') {
      await deps.stateRepo.saveSession(userId, 'admin_vacancy', 'description', { ...payload, skills: text.slice(0, 400) }, deps.config.sessionTtlMs);
      await ctx.reply('5/5: Введіть короткий опис вакансії:');
      return true;
    }
    if (step === 'description') {
      const created = await deps.vacancyRepo.create({
        title: String(payload.title ?? 'Нова вакансія'),
        workFormat: (payload.workFormat as WorkFormat) ?? 'remote',
        salaryRange: String(payload.salaryRange ?? 'За результатами співбесіди'),
        skills: String(payload.skills ?? ''),
        description: text.slice(0, 1500),
        testTask: null,
      });
      await deps.stateRepo.clearSession(userId);
      const list = await deps.vacancyRepo.listAll();
      await ctx.reply(`✅ Вакансію <b>#${created.id} ${escapeHtml(created.title)}</b> створено!`, { parse_mode: 'HTML' });
      await ctx.reply(buildAdminVacanciesText(list), {
        parse_mode: 'HTML',
        reply_markup: buildAdminVacanciesKeyboard(list),
      });
      return true;
    }
  }

  return false;
}
