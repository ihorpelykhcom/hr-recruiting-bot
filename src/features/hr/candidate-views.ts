import { InlineKeyboard } from 'grammy';
import { clampTelegramMessage, escapeHtml, truncatePlainText } from '../../shared/html.ts';
import { formatLocalDate } from '../../shared/time.ts';
import type { ApplicationRow, VacancyRow } from '../../shared/types.ts';
import { STATUS_LABELS, WORK_FORMAT_LABELS } from './status.ts';

export function buildHomeText(companyName: string, isAdmin: boolean): string {
  const lines = [
    `👋 Вітаємо в <b>${escapeHtml(companyName)}</b>!`,
    '',
    'Тут ви можете переглянути відкриті вакансії, відгукнутися за 2 хвилини та отримати швидкий зворотний звʼязок.',
    '',
    '• Оберіть вакансію нижче або перевірте статус своїх заявок.',
    '• Скасувати активну анкету можна командою /cancel.',
  ];
  if (isAdmin) lines.push('• Панель рекрутера: /admin');
  return lines.join('\n');
}

export function buildHomeKeyboard(isAdmin: boolean): InlineKeyboard {
  const kb = new InlineKeyboard()
    .text('💼 Відкриті вакансії', 'vac:list')
    .row()
    .text('📋 Мої заявки', 'my:apps');
  if (isAdmin) {
    kb.row().text('🛠 Панель рекрутера', 'adm:home');
  }
  return kb;
}

export function buildVacancyListText(vacancies: VacancyRow[], companyName: string): string {
  if (!vacancies.length) {
    return `Наразі у <b>${escapeHtml(companyName)}</b> немає активних вакансій. Зазирніть пізніше!`;
  }
  const lines = [`💼 <b>Відкриті вакансії — ${escapeHtml(companyName)}</b>`, ''];
  for (const v of vacancies) {
    lines.push(
      `<b>${escapeHtml(v.title)}</b>`,
      `${WORK_FORMAT_LABELS[v.work_format] ?? escapeHtml(v.work_format)} • ${escapeHtml(v.salary_range)}`,
      `Стек: <i>${escapeHtml(truncatePlainText(v.skills, 100))}</i>`,
      '',
    );
  }
  return clampTelegramMessage(lines.join('\n'));
}

export function buildVacancyListKeyboard(vacancies: VacancyRow[]): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const v of vacancies) {
    kb.text(`📌 ${truncatePlainText(v.title, 34)}`, `vac:view:${v.id}`).row();
  }
  return kb.text('⬅️ На головну', 'home');
}

export function buildVacancyDetailText(vacancy: VacancyRow): string {
  const lines = [
    `💼 <b>${escapeHtml(vacancy.title)}</b>`,
    '',
    `<b>Формат:</b> ${WORK_FORMAT_LABELS[vacancy.work_format] ?? escapeHtml(vacancy.work_format)}`,
    `<b>Зарплата:</b> ${escapeHtml(vacancy.salary_range)}`,
    `<b>Навички:</b> ${escapeHtml(vacancy.skills)}`,
    '',
    escapeHtml(vacancy.description),
  ];
  if (vacancy.test_task) {
    lines.push('', `📝 <b>Міні-тестове (необовʼязково):</b>\n${escapeHtml(vacancy.test_task)}`);
  }
  return clampTelegramMessage(lines.join('\n'));
}

export function buildVacancyDetailKeyboard(vacancyId: number): InlineKeyboard {
  return new InlineKeyboard()
    .text('✅ Відгукнутися', `apply:start:${vacancyId}`)
    .row()
    .text('⬅️ До списку вакансій', 'vac:list');
}

export function buildMyApplicationsText(apps: ApplicationRow[], timeZone: string): string {
  if (!apps.length) {
    return 'У вас поки що немає поданих заявок.\n\nНатисніть «Відкриті вакансії», щоб відгукнутися!';
  }
  const lines = ['📋 <b>Мої заявки</b>', ''];
  for (const app of apps) {
    lines.push(
      `<b>#${app.id} — ${escapeHtml(app.vacancy_title ?? `Вакансія #${app.vacancy_id}`)}</b>`,
      `Статус: ${STATUS_LABELS[app.status] ?? escapeHtml(app.status)}`,
      `Подано: ${escapeHtml(formatLocalDate(app.created_at, timeZone))}`,
      '',
    );
  }
  return clampTelegramMessage(lines.join('\n'));
}

export function buildMyApplicationsKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('💼 Відкриті вакансії', 'vac:list')
    .row()
    .text('⬅️ На головну', 'home');
}

export function buildApplicationSubmittedText(appId: number, vacancyTitle: string): string {
  return [
    `✅ <b>Заявку #${appId} надіслано!</b>`,
    '',
    `Вакансія: <b>${escapeHtml(vacancyTitle)}</b>`,
    'Наш ШІ-асистент уже передав структуровану картку рекрутеру. Щойно статус зміниться, ви отримаєте сповіщення тут.',
  ].join('\n');
}
