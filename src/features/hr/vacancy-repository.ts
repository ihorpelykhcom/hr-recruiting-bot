import type { D1Database } from '@cloudflare/workers-types';
import type { VacancyRow, WorkFormat } from '../../shared/types.ts';

export interface CreateVacancyInput {
  title: string;
  workFormat: WorkFormat;
  salaryRange: string;
  skills: string;
  description: string;
  testTask: string | null;
}

export class VacancyRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async listActive(): Promise<VacancyRow[]> {
    const { results } = await this.db
      .prepare(
        `SELECT id, title, work_format, salary_range, skills, description, test_task, is_active, created_at, updated_at
         FROM hr_vacancies
         WHERE is_active = 1
         ORDER BY id ASC`,
      )
      .all<VacancyRow>();
    return results ?? [];
  }

  async listAll(): Promise<VacancyRow[]> {
    const { results } = await this.db
      .prepare(
        `SELECT id, title, work_format, salary_range, skills, description, test_task, is_active, created_at, updated_at
         FROM hr_vacancies
         ORDER BY is_active DESC, id DESC`,
      )
      .all<VacancyRow>();
    return results ?? [];
  }

  async getById(id: number): Promise<VacancyRow | null> {
    return this.db
      .prepare(
        `SELECT id, title, work_format, salary_range, skills, description, test_task, is_active, created_at, updated_at
         FROM hr_vacancies
         WHERE id = ?`,
      )
      .bind(id)
      .first<VacancyRow>();
  }

  async create(input: CreateVacancyInput): Promise<VacancyRow> {
    const result = await this.db
      .prepare(
        `INSERT INTO hr_vacancies (title, work_format, salary_range, skills, description, test_task, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)
         RETURNING id, title, work_format, salary_range, skills, description, test_task, is_active, created_at, updated_at`,
      )
      .bind(
        input.title.trim(),
        input.workFormat,
        input.salaryRange.trim(),
        input.skills.trim(),
        input.description.trim(),
        input.testTask?.trim() || null,
      )
      .first<VacancyRow>();
    if (!result) throw new Error('Failed to insert vacancy');
    return result;
  }

  async toggleActive(id: number): Promise<VacancyRow | null> {
    return this.db
      .prepare(
        `UPDATE hr_vacancies
         SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END,
             updated_at = datetime('now')
         WHERE id = ?
         RETURNING id, title, work_format, salary_range, skills, description, test_task, is_active, created_at, updated_at`,
      )
      .bind(id)
      .first<VacancyRow>();
  }
}
