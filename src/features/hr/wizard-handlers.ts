import { InlineKeyboard, type Bot, type Context } from 'grammy';
import { escapeHtml } from '../../shared/html.ts';
import { isSafeHttpsUrl, sanitizeFilename } from '../../shared/security.ts';
import { isAdminUser, safeAnswerCallback } from '../../shared/telegram.ts';
import type { AppConfig } from '../../shared/types.ts';
import { scoreCandidateFallback, screenCandidate } from '../ai/screener.ts';
import type { ApplicationRepository } from './application-repository.ts';
import { buildApplicationSubmittedText, buildHomeKeyboard } from './candidate-views.ts';
import { notifyRecruiters } from './recruiter-notify.ts';
import type { HrStateRepository } from './repository.ts';
import type { VacancyRepository } from './vacancy-repository.ts';

export interface ApplySessionPayload extends Record<string, unknown> {
  vacancyId: number;
  vacancyTitle: string;
  fullName?: string;
  contact?: string;
  experienceSummary?: string;
  resumeText?: string | null;
  resumeFileId?: string | null;
  resumeFileName?: string | null;
}

const ALLOWED_RESUME_EXT_RE = /\.(pdf|doc|docx)$/i;

export interface WizardDeps {
  config: AppConfig;
  stateRepo: HrStateRepository;
  vacancyRepo: VacancyRepository;
  appRepo: ApplicationRepository;
  waitUntil?: (promise: Promise<unknown>) => void;
}

async function finalizeApplication(
  ctx: Context,
  bot: Bot,
  deps: WizardDeps,
  userId: number,
  payload: ApplySessionPayload,
  testTaskAnswer: string | null,
): Promise<void> {
  const vacancy = await deps.vacancyRepo.getById(payload.vacancyId);
  if (!vacancy) {
    await deps.stateRepo.clearSession(userId);
    await ctx.reply('На жаль, вакансію не знайдено.');
    return;
  }

  const cooldown = await deps.stateRepo.checkAiCooldown(userId, deps.config.aiCooldownMs);
  const input = {
    vacancy,
    fullName: payload.fullName ?? 'Кандидат',
    experienceSummary: payload.experienceSummary ?? '',
    resumeText: payload.resumeText ?? null,
    resumeFileName: payload.resumeFileName ?? null,
    testTaskAnswer,
  };

  await ctx.reply('⏳ Оцінюємо вашу заявку та передаємо рекрутеру...');

  const screening = cooldown.allowed
    ? await screenCandidate(deps.config, input)
    : scoreCandidateFallback(input);

  const created = await deps.appRepo.create({
    vacancyId: vacancy.id,
    userId,
    username: ctx.from?.username ?? null,
    fullName: input.fullName,
    contact: payload.contact ?? '',
    experienceSummary: input.experienceSummary,
    resumeText: input.resumeText,
    resumeFileId: payload.resumeFileId ?? null,
    resumeFileName: input.resumeFileName,
    testTaskAnswer,
    screening,
  });

  await deps.stateRepo.clearSession(userId);

  const isAdmin = isAdminUser(userId, deps.config.adminIds);
  await ctx.reply(buildApplicationSubmittedText(created.id, vacancy.title), {
    parse_mode: 'HTML',
    reply_markup: buildHomeKeyboard(isAdmin),
  });

  const notifyTask = notifyRecruiters(bot, deps.config, created, vacancy);
  if (deps.waitUntil) deps.waitUntil(notifyTask);
  else await notifyTask;
}

export function registerApplySkipCallback(bot: Bot, deps: WizardDeps): void {
  bot.callbackQuery('apply:skip_test', async (ctx) => {
    await safeAnswerCallback(ctx);
    const userId = ctx.from?.id;
    if (!userId) return;
    const session = await deps.stateRepo.getSession<ApplySessionPayload>(userId);
    if (!session || session.mode !== 'apply' || session.step !== 'test_task') {
      await ctx.reply('Немає активного кроку тестового завдання.');
      return;
    }
    await finalizeApplication(ctx, bot, deps, userId, session.payload, null);
  });
}

export async function handleApplyStepMessage(
  ctx: Context,
  bot: Bot,
  deps: WizardDeps,
  userId: number,
  step: string,
  payload: ApplySessionPayload,
): Promise<boolean> {
  const text = ctx.message?.text?.trim() ?? '';
  const doc = ctx.message?.document;

  if (step === 'full_name') {
    if (text.length < 2 || text.length > 100) {
      await ctx.reply('Будь ласка, введіть коректне імʼя та прізвище (від 2 до 100 символів).');
      return true;
    }
    await deps.stateRepo.saveSession(userId, 'apply', 'contact', { ...payload, fullName: text }, deps.config.sessionTtlMs);
    await ctx.reply('Крок 2/5: Вкажіть ваш <b>контакт</b> (телефон або <code>@username</code> / email).', { parse_mode: 'HTML' });
    return true;
  }

  if (step === 'contact') {
    if (text.length < 4 || text.length > 120) {
      await ctx.reply('Вкажіть дійсний контакт (телефон, @username або email).');
      return true;
    }
    await deps.stateRepo.saveSession(userId, 'apply', 'experience', { ...payload, contact: text }, deps.config.sessionTtlMs);
    await ctx.reply('Крок 3/5: Коротко опишіть ваш <b>досвід (у роках) та ключовий стек</b>.', { parse_mode: 'HTML' });
    return true;
  }

  if (step === 'experience') {
    if (text.length < 10 || text.length > 1500) {
      await ctx.reply('Розкажіть трохи детальніше про досвід (мінімум 10 символів).');
      return true;
    }
    await deps.stateRepo.saveSession(userId, 'apply', 'resume', { ...payload, experienceSummary: text }, deps.config.sessionTtlMs);
    await ctx.reply('Крок 4/5: Надішліть <b>резюме текстом</b> або прикріпіть файл <b>PDF / DOC / DOCX</b>.', { parse_mode: 'HTML' });
    return true;
  }

  if (step === 'resume') {
    let nextPayload: ApplySessionPayload | null = null;
    if (doc) {
      const fileName = sanitizeFilename(doc.file_name ?? 'resume.pdf');
      if (!ALLOWED_RESUME_EXT_RE.test(fileName)) {
        await ctx.reply('Підтримуються лише файли PDF, DOC або DOCX. Або надішліть резюме текстом.');
        return true;
      }
      if ((doc.file_size ?? 0) > 10 * 1024 * 1024) {
        await ctx.reply('Файл завеликий (максимум 10 МБ).');
        return true;
      }
      nextPayload = { ...payload, resumeFileId: doc.file_id, resumeFileName: fileName, resumeText: null };
    } else if (text.length >= 20) {
      nextPayload = { ...payload, resumeText: text.slice(0, 3500), resumeFileId: null, resumeFileName: null };
    } else {
      await ctx.reply('Надішліть текст резюме (від 20 символів) або завантажте PDF/DOC/DOCX.');
      return true;
    }
    const vacancy = await deps.vacancyRepo.getById(payload.vacancyId);
    await deps.stateRepo.saveSession(userId, 'apply', 'test_task', nextPayload, deps.config.sessionTtlMs);
    const prompt = vacancy?.test_task ? `\n\n<i>${escapeHtml(vacancy.test_task)}</i>` : '';
    await ctx.reply(
      `Крок 5/5 (необовʼязково): Надішліть відповідь на <b>тестове завдання</b> текстом або посиланням <code>https://...</code>:${prompt}`,
      { parse_mode: 'HTML', reply_markup: new InlineKeyboard().text('⏭ Пропустити і надіслати', 'apply:skip_test') },
    );
    return true;
  }

  if (step === 'test_task') {
    if (!text) {
      await ctx.reply('Надішліть текст або https:// посилання, або натисніть «Пропустити».');
      return true;
    }
    if (/^https?:\/\//i.test(text) && !isSafeHttpsUrl(text)) {
      await ctx.reply('Посилання має починатися з https:// та бути коректним URL.');
      return true;
    }
    await finalizeApplication(ctx, bot, deps, userId, payload, text.slice(0, 1500));
    return true;
  }

  return false;
}
