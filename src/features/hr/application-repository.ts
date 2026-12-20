import type { D1Database } from '@cloudflare/workers-types';
import type { ApplicationRow, ApplicationStatus, FunnelStats, ScreeningResult } from '../../shared/types.ts';

export interface CreateApplicationInput {
  vacancyId: number;
  userId: number;
  username: string | null;
  fullName: string;
  contact: string;
  experienceSummary: string;
  resumeText: string | null;
  resumeFileId: string | null;
  resumeFileName: string | null;
  testTaskAnswer: string | null;
  screening: ScreeningResult;
}

export interface ListApplicationsOptions {
  status?: ApplicationStatus | 'all';
  sort?: 'newest' | 'score';
  limit?: number;
  offset?: number;
}

export class ApplicationRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async create(input: CreateApplicationInput): Promise<ApplicationRow> {
    const row = await this.db
      .prepare(
        `INSERT INTO hr_applications (
          vacancy_id, user_id, username, full_name, contact, experience_summary,
          resume_text, resume_file_id, resume_file_name, test_task_answer,
          ai_score, ai_summary, ai_strengths_json, ai_risks_json, ai_recommendation, ai_source, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')
        RETURNING *`,
      )
      .bind(
        input.vacancyId,
        input.userId,
        input.username,
        input.fullName,
        input.contact,
        input.experienceSummary,
        input.resumeText,
        input.resumeFileId,
        input.resumeFileName,
        input.testTaskAnswer,
        input.screening.score,
        input.screening.summary,
        JSON.stringify(input.screening.strengths),
        JSON.stringify(input.screening.risks),
        input.screening.recommendation,
        input.screening.source,
      )
      .first<ApplicationRow>();

    if (!row) throw new Error('Failed to create application');
    return row;
  }

  async getById(id: number): Promise<ApplicationRow | null> {
    return this.db
      .prepare(
        `SELECT a.*, v.title AS vacancy_title
         FROM hr_applications a
         LEFT JOIN hr_vacancies v ON v.id = a.vacancy_id
         WHERE a.id = ?`,
      )
      .bind(id)
      .first<ApplicationRow>();
  }

  async listByUser(userId: number, limit = 15): Promise<ApplicationRow[]> {
    const { results } = await this.db
      .prepare(
        `SELECT a.*, v.title AS vacancy_title
         FROM hr_applications a
         LEFT JOIN hr_vacancies v ON v.id = a.vacancy_id
         WHERE a.user_id = ?
         ORDER BY a.id DESC
         LIMIT ?`,
      )
      .bind(userId, limit)
      .all<ApplicationRow>();
    return results ?? [];
  }

  async listAdmin(options: ListApplicationsOptions = {}): Promise<{ items: ApplicationRow[]; total: number }> {
    const status = options.status && options.status !== 'all' ? options.status : null;
    const orderBy = options.sort === 'score' ? 'a.ai_score DESC, a.id DESC' : 'a.id DESC';
    const limit = Math.max(1, Math.min(20, options.limit ?? 6));
    const offset = Math.max(0, options.offset ?? 0);

    const whereClause = status ? 'WHERE a.status = ?' : '';
    const countStmt = status
      ? this.db.prepare(`SELECT COUNT(*) AS cnt FROM hr_applications a ${whereClause}`).bind(status)
      : this.db.prepare('SELECT COUNT(*) AS cnt FROM hr_applications a');
    const countRow = await countStmt.first<{ cnt: number }>();

    const listSql = `SELECT a.*, v.title AS vacancy_title
      FROM hr_applications a
      LEFT JOIN hr_vacancies v ON v.id = a.vacancy_id
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?`;

    const listStmt = status
      ? this.db.prepare(listSql).bind(status, limit, offset)
      : this.db.prepare(listSql).bind(limit, offset);

    const { results } = await listStmt.all<ApplicationRow>();
    return { items: results ?? [], total: Number(countRow?.cnt ?? 0) };
  }

  async listForExport(limit = 500): Promise<ApplicationRow[]> {
    const { results } = await this.db
      .prepare(
        `SELECT a.*, v.title AS vacancy_title
         FROM hr_applications a
         LEFT JOIN hr_vacancies v ON v.id = a.vacancy_id
         ORDER BY a.id DESC
         LIMIT ?`,
      )
      .bind(limit)
      .all<ApplicationRow>();
    return results ?? [];
  }

  async updateStatus(id: number, status: ApplicationStatus): Promise<void> {
    await this.db
      .prepare(`UPDATE hr_applications SET status = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(status, id)
      .run();
  }

  async updateNote(id: number, note: string): Promise<void> {
    await this.db
      .prepare(`UPDATE hr_applications SET recruiter_note = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(note.trim() || null, id)
      .run();
  }

  async getFunnelStats(): Promise<FunnelStats> {
    const byStatus: Record<ApplicationStatus, number> = {
      new: 0,
      screening: 0,
      interview: 0,
      offer: 0,
      rejected: 0,
    };

    const { results } = await this.db
      .prepare('SELECT status, COUNT(*) AS cnt FROM hr_applications GROUP BY status')
      .all<{ status: ApplicationStatus; cnt: number }>();

    for (const row of results ?? []) {
      if (row.status in byStatus) byStatus[row.status] = Number(row.cnt);
    }

    const totals = await this.db
      .prepare('SELECT COUNT(*) AS total, COALESCE(AVG(ai_score), 0) AS avg_score FROM hr_applications')
      .first<{ total: number; avg_score: number }>();

    return {
      total: Number(totals?.total ?? 0),
      avgScore: Math.round(Number(totals?.avg_score ?? 0)),
      byStatus,
    };
  }
}
