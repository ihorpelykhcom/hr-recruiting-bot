import type { D1Database } from '@cloudflare/workers-types';
import type { SessionMode, SessionRow } from '../../shared/types.ts';

export class HrStateRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async claimUpdate(updateId: number): Promise<boolean> {
    const result = await this.db
      .prepare('INSERT OR IGNORE INTO hr_processed_updates (update_id) VALUES (?)')
      .bind(updateId)
      .run();
    return Number(result.meta?.changes ?? 0) > 0;
  }

  async getSession<T extends Record<string, unknown>>(
    userId: number,
  ): Promise<{ mode: SessionMode; step: string; payload: T } | null> {
    const row = await this.db
      .prepare(
        `SELECT user_id, mode, step, payload_json, expires_at, updated_at
         FROM hr_sessions
         WHERE user_id = ?`,
      )
      .bind(userId)
      .first<SessionRow>();

    if (!row) return null;
    if (Date.parse(row.expires_at) <= Date.now()) {
      await this.clearSession(userId);
      return null;
    }
    try {
      const payload = JSON.parse(row.payload_json) as T;
      return { mode: row.mode, step: row.step, payload };
    } catch {
      await this.clearSession(userId);
      return null;
    }
  }

  async saveSession(
    userId: number,
    mode: SessionMode,
    step: string,
    payload: Record<string, unknown>,
    ttlMs: number,
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    await this.db
      .prepare(
        `INSERT INTO hr_sessions (user_id, mode, step, payload_json, expires_at, updated_at)
         VALUES (?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id) DO UPDATE SET
           mode = excluded.mode,
           step = excluded.step,
           payload_json = excluded.payload_json,
           expires_at = excluded.expires_at,
           updated_at = datetime('now')`,
      )
      .bind(userId, mode, step, JSON.stringify(payload), expiresAt)
      .run();
  }

  async clearSession(userId: number): Promise<void> {
    await this.db.prepare('DELETE FROM hr_sessions WHERE user_id = ?').bind(userId).run();
  }

  async checkAiCooldown(userId: number, cooldownMs: number): Promise<{ allowed: boolean; waitSeconds: number }> {
    const now = Date.now();
    const row = await this.db
      .prepare('SELECT last_ai_at FROM hr_rate_limits WHERE user_id = ?')
      .bind(userId)
      .first<{ last_ai_at: number }>();

    if (row && now - row.last_ai_at < cooldownMs) {
      return {
        allowed: false,
        waitSeconds: Math.max(1, Math.ceil((cooldownMs - (now - row.last_ai_at)) / 1000)),
      };
    }

    await this.db
      .prepare(
        `INSERT INTO hr_rate_limits (user_id, last_ai_at)
         VALUES (?, ?)
         ON CONFLICT(user_id) DO UPDATE SET last_ai_at = excluded.last_ai_at`,
      )
      .bind(userId, now)
      .run();

    return { allowed: true, waitSeconds: 0 };
  }
}
