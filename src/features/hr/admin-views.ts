import { InlineKeyboard } from 'grammy';
import { clampTelegramMessage, escapeHtml, formatList, truncatePlainText } from '../../shared/html.ts';
import { formatLocalDate } from '../../shared/time.ts';
import type { ApplicationRow, ApplicationStatus, FunnelStats, VacancyRow } from '../../shared/types.ts';
import {
  RECOMMENDATION_LABELS,
  STATUS_LABELS,
  WORK_FORMAT_LABELS,
  scoreBadge,
} from './status.ts';

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function buildAdminHomeText(stats: FunnelStats, companyName: string): string {
  return [
    `🛠 <b>Панель рекрутера — ${escapeHtml(companyName)}</b>`,
    '',
    `Всього заявок: <b>${stats.total}</b>`,
    `Середній AI-бал: <b>${scoreBadge(stats.avgScore)}</b>`,
    '',
    `${STATUS_LABELS.new}: <b>${stats.byStatus.new}</b>`,
    `${STATUS_LABELS.screening}: <b>${stats.byStatus.screening}</b>`,
    `${STATUS_LABELS.interview}: <b>${stats.byStatus.interview}</b>`,
    `${STATUS_LABELS.offer}: <b>${stats.byStatus.offer}</b>`,
    `${STATUS_LABELS.rejected}: <b>${stats.byStatus.rejected}</b>`,
  ].join('\n');
}

export function buildAdminHomeKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('📥 Усі заявки', 'adm:apps:all:newest:0')
    .text('🔥 Топ за AI', 'adm:apps:all:score:0')
    .row()
    .text('💼 Вакансії (CRUD)', 'adm:vacs')
    .text('📤 Експорт CSV', 'adm:csv')
    .row()
    .text('⬅️ На головну', 'home');
}

export function buildAdminAppsText(
  items: ApplicationRow[],
  total: number,
  status: ApplicationStatus | 'all',
  sort: 'newest' | 'score',
  page: number,
  pageSize: number,
): string {
  const filterLabel = status === 'all' ? 'Усі' : STATUS_LABELS[status];
  const sortLabel = sort === 'score' ? 'за AI-балом' : 'найновіші';
  const lines = [
    `📥 <b>Заявки (${escapeHtml(filterLabel)}, ${sortLabel}) — ${total} шт.</b>`,
    '',
  ];
  if (!items.length) {
    lines.push('Заявок за цим фільтром поки немає.');
  } else {
    for (const app of items) {
      lines.push(
        `<b>#${app.id}</b> ${scoreBadge(app.ai_score)} • ${STATUS_LABELS[app.status]}`,
        `${escapeHtml(truncatePlainText(app.full_name, 40))} — ${escapeHtml(truncatePlainText(app.vacancy_title ?? `#${app.vacancy_id}`, 36))}`,
        '',
      );
    }
    const pages = Math.max(1, Math.ceil(total / pageSize));
    lines.push(`Сторінка ${page + 1} / ${pages}`);
  }
  return clampTelegramMessage(lines.join('\n'));
}

export function buildAdminAppsKeyboard(
  items: ApplicationRow[],
  total: number,
  status: ApplicationStatus | 'all',
  sort: 'newest' | 'score',
  page: number,
  pageSize: number,
): InlineKeyboard {
  const kb = new InlineKeyboard()
    .text(status === 'all' ? '• Усі' : 'Усі', `adm:apps:all:${sort}:0`)
    .text(status === 'new' ? '• Нові' : 'Нові', `adm:apps:new:${sort}:0`)
    .text(status === 'interview' ? '• Інтервʼю' : 'Інтервʼю', `adm:apps:interview:${sort}:0`)
    .row();

  for (const app of items) {
    kb.text(
      `#${app.id} ${truncatePlainText(app.full_name, 18)} (${app.ai_score})`,
      `adm:app:${app.id}`,
    ).row();
  }

  const maxPage = Math.max(0, Math.ceil(total / pageSize) - 1);
  if (maxPage > 0) {
    if (page > 0) kb.text('⬅️', `adm:apps:${status}:${sort}:${page - 1}`);
    kb.text(sort === 'score' ? '🕒 За датою' : '🔥 За AI', `adm:apps:${status}:${sort === 'score' ? 'newest' : 'score'}:0`);
    if (page < maxPage) kb.text('➡️', `adm:apps:${status}:${sort}:${page + 1}`);
    kb.row();
  } else {
    kb.text(sort === 'score' ? '🕒 За датою' : '🔥 За AI', `adm:apps:${status}:${sort === 'score' ? 'newest' : 'score'}:0`).row();
  }

  return kb.text('⬅️ До панелі', 'adm:home');
}

export function buildCandidateDetailText(app: ApplicationRow, timeZone: string, header = 'Картка кандидата'): string {
  const strengths = safeJsonArray(app.ai_strengths_json);
  const risks = safeJsonArray(app.ai_risks_json);
  const handle = app.username ? ` (@${escapeHtml(app.username)})` : '';
  const sourceLabel = app.ai_source === 'nvidia' ? 'NVIDIA AI' : 'Fallback скоринг';

  const lines = [
    `👤 <b>${escapeHtml(header)} #${app.id}</b>`,
    `<b>Вакансія:</b> ${escapeHtml(app.vacancy_title ?? `#${app.vacancy_id}`)}`,
    `<b>Статус:</b> ${STATUS_LABELS[app.status]}`,
    `<b>Імʼя:</b> ${escapeHtml(app.full_name)}${handle}`,
    `<b>Контакт:</b> ${escapeHtml(app.contact)}`,
    `<b>Дата:</b> ${escapeHtml(formatLocalDate(app.created_at, timeZone))}`,
    '',
    `🤖 <b>AI-скрінінг (${sourceLabel}):</b> ${scoreBadge(app.ai_score)}`,
    `<b>Рекомендація:</b> ${RECOMMENDATION_LABELS[app.ai_recommendation] ?? escapeHtml(app.ai_recommendation)}`,
    app.ai_summary ? escapeHtml(truncatePlainText(app.ai_summary, 320)) : '',
    '',
    `<b>Сильні сторони:</b>\n${formatList(strengths)}`,
    `<b>Ризики / питання:</b>\n${formatList(risks)}`,
    '',
    `<b>Досвід / стек:</b>\n${escapeHtml(truncatePlainText(app.experience_summary, 600))}`,
  ];

  if (app.resume_text) {
    lines.push('', `<b>Резюме (текст):</b>\n${escapeHtml(truncatePlainText(app.resume_text, 600))}`);
  }
  if (app.resume_file_name) {
    lines.push('', `📎 <b>Файл резюме:</b> ${escapeHtml(app.resume_file_name)}`);
  }
  if (app.test_task_answer) {
    lines.push('', `📝 <b>Тестове:</b>\n${escapeHtml(truncatePlainText(app.test_task_answer, 400))}`);
  }
  if (app.recruiter_note) {
    lines.push('', `🗒 <b>Нотатка рекрутера:</b>\n${escapeHtml(truncatePlainText(app.recruiter_note, 300))}`);
  }

  return clampTelegramMessage(lines.filter((line) => line !== undefined).join('\n'));
}

export function buildCandidateActionKeyboard(appId: number, includeBack = true): InlineKeyboard {
  const kb = new InlineKeyboard()
    .text('🤝 На інтервʼю', `adm:st:${appId}:interview`)
    .text('🎉 Оффер', `adm:st:${appId}:offer`)
    .row()
    .text('❌ Відмовити', `adm:st:${appId}:rejected`)
    .text('✉️ Написати', `adm:reply:${appId}`)
    .row()
    .text('🔎 Скрінінг', `adm:st:${appId}:screening`)
    .text('🗒 Нотатка', `adm:note:${appId}`);
  if (includeBack) {
    kb.row().text('⬅️ До списку заявок', 'adm:apps:all:newest:0');
  }
  return kb;
}

export function buildAdminVacanciesText(vacancies: VacancyRow[]): string {
  const lines = ['💼 <b>Керування вакансіями</b>', ''];
  if (!vacancies.length) lines.push('Вакансій ще немає.');
  for (const v of vacancies) {
    const state = v.is_active ? '🟢 Активна' : '⚪️ Прихована';
    lines.push(`<b>#${v.id} ${escapeHtml(v.title)}</b> — ${state}`, `${WORK_FORMAT_LABELS[v.work_format]} • ${escapeHtml(v.salary_range)}`, '');
  }
  return clampTelegramMessage(lines.join('\n'));
}

export function buildAdminVacanciesKeyboard(vacancies: VacancyRow[]): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const v of vacancies) {
    const icon = v.is_active ? '🟢' : '⚪️';
    kb.text(`${icon} ${truncatePlainText(v.title, 30)}`, `adm:vtog:${v.id}`).row();
  }
  return kb
    .text('➕ Додати вакансію', 'adm:vadd')
    .row()
    .text('⬅️ До панелі', 'adm:home');
}
