import type { D1Database } from '@cloudflare/workers-types';

export type ApplicationStatus = 'new' | 'screening' | 'interview' | 'offer' | 'rejected';

export type AiRecommendation = 'strong_hire' | 'interview' | 'maybe' | 'reject';

export type WorkFormat = 'remote' | 'office' | 'hybrid';

export type SessionMode = 'apply' | 'admin_note' | 'admin_reply' | 'admin_vacancy';

export type WaitUntilFn = (promise: Promise<unknown>) => void;

export interface Env {
  DB: D1Database;
  BOT_TOKEN?: string;
  WEBHOOK_SECRET?: string;
  BACKEND_API_URL?: string;
  INTERNAL_API_SECRET?: string;
  NVIDIA_API_KEY?: string;
  AI_BASE_URL?: string;
  AI_MODEL?: string;
  COMPANY_NAME?: string;
  ADMIN_IDS?: string;
  TIME_ZONE?: string;
  RECRUITER_WEBHOOK_URL?: string;
}

export interface AppConfig {
  db: D1Database;
  botToken: string;
  webhookSecret: string;
  backendApiUrl: string;
  internalApiSecret: string;
  nvidiaApiKey: string | null;
  aiBaseUrl: string;
  aiModel: string;
  companyName: string;
  adminIds: number[];
  timeZone: string;
  recruiterWebhookUrl: string | null;
  aiCooldownMs: number;
  sessionTtlMs: number;
}

export interface VacancyRow {
  id: number;
  title: string;
  work_format: WorkFormat;
  salary_range: string;
  skills: string;
  description: string;
  test_task: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface ApplicationRow {
  id: number;
  vacancy_id: number;
  vacancy_title?: string;
  user_id: number;
  username: string | null;
  full_name: string;
  contact: string;
  experience_summary: string;
  resume_text: string | null;
  resume_file_id: string | null;
  resume_file_name: string | null;
  test_task_answer: string | null;
  ai_score: number;
  ai_summary: string | null;
  ai_strengths_json: string;
  ai_risks_json: string;
  ai_recommendation: AiRecommendation;
  ai_source: 'nvidia' | 'fallback';
  status: ApplicationStatus;
  recruiter_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScreeningResult {
  score: number;
  summary: string;
  strengths: string[];
  risks: string[];
  recommendation: AiRecommendation;
  source: 'nvidia' | 'fallback';
}

export interface SessionRow {
  user_id: number;
  mode: SessionMode;
  step: string;
  payload_json: string;
  expires_at: string;
  updated_at: string;
}

export interface FunnelStats {
  total: number;
  avgScore: number;
  byStatus: Record<ApplicationStatus, number>;
}
