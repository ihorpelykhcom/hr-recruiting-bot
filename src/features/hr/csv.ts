import { csvRow } from '../../shared/security.ts';
import type { ApplicationRow } from '../../shared/types.ts';

export function buildApplicationsCsv(apps: ApplicationRow[]): string {
  const header = csvRow([
    'ID', 'Вакансія', 'Статус', 'AI Score', 'Рекомендація', 'AI Джерело',
    'ПІБ', 'Username', 'Контакт', 'Досвід', 'Файл резюме', 'Тестове', 'Нотатка', 'Створено',
  ]);
  const rows = apps.map((a) => csvRow([
    a.id,
    a.vacancy_title ?? `#${a.vacancy_id}`,
    a.status,
    a.ai_score,
    a.ai_recommendation,
    a.ai_source,
    a.full_name,
    a.username ? `@${a.username}` : '',
    a.contact,
    a.experience_summary,
    a.resume_file_name ?? '',
    a.test_task_answer ?? '',
    a.recruiter_note ?? '',
    a.created_at,
  ]));
  return `\uFEFF${[header, ...rows].join('\n')}`;
}
