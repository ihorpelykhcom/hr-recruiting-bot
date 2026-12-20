import { InputFile, type Bot } from 'grammy';
import { escapeHtml } from '../../shared/html.ts';
import { isAdminUser, safeAnswerCallback, safeEditOrReply } from '../../shared/telegram.ts';
import type { AppConfig, ApplicationStatus } from '../../shared/types.ts';
import {
  buildAdminHomeKeyboard,
  buildAdminHomeText,
  buildAdminAppsKeyboard,
  buildAdminAppsText,
  buildCandidateActionKeyboard,
  buildCandidateDetailText,
} from './admin-views.ts';
import { buildApplicationsCsv } from './csv.ts';
import type { ApplicationRepository } from './application-repository.ts';
import type { HrStateRepository } from './repository.ts';
import {
  STATUS_LABELS,
  STATUS_NOTIFY_TEXT,
  canTransitionStatus,
  isApplicationStatus,
} from './status.ts';

const PAGE_SIZE = 5;

export interface AdminHandlerDeps {
  config: AppConfig;
  stateRepo: HrStateRepository;
  appRepo: ApplicationRepository;
}

export function registerAdminHandlers(bot: Bot, deps: AdminHandlerDeps): void {
  const { config, stateRepo, appRepo } = deps;
  const requireAdmin = (userId: number | undefined): boolean => isAdminUser(userId, config.adminIds);

  bot.command('admin', async (ctx) => {
    if (!requireAdmin(ctx.from?.id)) {
      await ctx.reply('Доступ до панелі рекрутера обмежено.');
      return;
    }
    await stateRepo.clearSession(ctx.from!.id);
    const stats = await appRepo.getFunnelStats();
    await ctx.reply(buildAdminHomeText(stats, config.companyName), {
      parse_mode: 'HTML',
      reply_markup: buildAdminHomeKeyboard(),
    });
  });

  bot.callbackQuery('adm:home', async (ctx) => {
    if (!requireAdmin(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    await safeAnswerCallback(ctx);
    await stateRepo.clearSession(ctx.from!.id);
    const stats = await appRepo.getFunnelStats();
    await safeEditOrReply(ctx, buildAdminHomeText(stats, config.companyName), {
      parse_mode: 'HTML',
      reply_markup: buildAdminHomeKeyboard(),
    });
  });

  bot.callbackQuery(/^adm:apps:(all|new|screening|interview|offer|rejected):(newest|score):(\d+)$/, async (ctx) => {
    if (!requireAdmin(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    await safeAnswerCallback(ctx);
    const rawStatus = ctx.match[1];
    const status: ApplicationStatus | 'all' = rawStatus === 'all' ? 'all' : (isApplicationStatus(rawStatus) ? rawStatus : 'all');
    const sort = ctx.match[2] === 'score' ? 'score' : 'newest';
    const page = Math.max(0, Number(ctx.match[3]));

    const { items, total } = await appRepo.listAdmin({
      status,
      sort,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    });

    await safeEditOrReply(ctx, buildAdminAppsText(items, total, status, sort, page, PAGE_SIZE), {
      parse_mode: 'HTML',
      reply_markup: buildAdminAppsKeyboard(items, total, status, sort, page, PAGE_SIZE),
    });
  });

  bot.callbackQuery(/^adm:app:(\d+)$/, async (ctx) => {
    if (!requireAdmin(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    await safeAnswerCallback(ctx);
    const id = Number(ctx.match[1]);
    const app = await appRepo.getById(id);
    if (!app) {
      await safeEditOrReply(ctx, 'Заявку не знайдено.', { reply_markup: buildAdminHomeKeyboard() });
      return;
    }
    await safeEditOrReply(ctx, buildCandidateDetailText(app, config.timeZone), {
      parse_mode: 'HTML',
      reply_markup: buildCandidateActionKeyboard(app.id),
      link_preview_options: { is_disabled: true },
    });
  });

  bot.callbackQuery(/^adm:st:(\d+):(new|screening|interview|offer|rejected)$/, async (ctx) => {
    if (!requireAdmin(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    const id = Number(ctx.match[1]);
    const target = ctx.match[2] as ApplicationStatus;
    const app = await appRepo.getById(id);
    if (!app) {
      await safeAnswerCallback(ctx, { text: 'Заявку не знайдено', show_alert: true });
      return;
    }
    if (!canTransitionStatus(app.status, target)) {
      await safeAnswerCallback(ctx, {
        text: `Перехід ${app.status} → ${target} недоступний.`,
        show_alert: true,
      });
      return;
    }

    await appRepo.updateStatus(id, target);
    const updated = await appRepo.getById(id);
    await safeAnswerCallback(ctx, { text: `Статус: ${STATUS_LABELS[target]}` });

    const note = STATUS_NOTIFY_TEXT[target];
    if (note) {
      try {
        await bot.api.sendMessage(
          app.user_id,
          `📬 <b>Оновлення по заявці #${app.id}</b> (${escapeHtml(app.vacancy_title ?? '')})\n\nСтатус: <b>${STATUS_LABELS[target]}</b>\n${escapeHtml(note)}`,
          { parse_mode: 'HTML' },
        );
      } catch {
        // Ignore if candidate blocked the bot.
      }
    }

    if (updated) {
      await safeEditOrReply(ctx, buildCandidateDetailText(updated, config.timeZone), {
        parse_mode: 'HTML',
        reply_markup: buildCandidateActionKeyboard(updated.id),
        link_preview_options: { is_disabled: true },
      });
    }
  });

  bot.callbackQuery('adm:csv', async (ctx) => {
    if (!requireAdmin(ctx.from?.id)) return safeAnswerCallback(ctx, { text: 'Немає доступу', show_alert: true });
    await safeAnswerCallback(ctx, { text: 'Готуємо CSV...' });
    const apps = await appRepo.listForExport(500);
    const csv = buildApplicationsCsv(apps);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const bytes = new TextEncoder().encode(csv);
    await ctx.replyWithDocument(new InputFile(bytes, `hr-applications-${dateStamp}.csv`), {
      caption: `📤 Експорт заявок (${apps.length} шт.) — ${dateStamp}`,
    });
  });
}
