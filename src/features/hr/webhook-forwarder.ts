import { isSafeHttpsUrl } from '../../shared/security.ts';
import type { ApplicationRow, VacancyRow } from '../../shared/types.ts';

export async function forwardApplicationWebhook(
  webhookUrl: string | null,
  application: ApplicationRow,
  vacancy: Pick<VacancyRow, 'id' | 'title' | 'work_format' | 'salary_range'>,
): Promise<boolean> {
  if (!webhookUrl || !isSafeHttpsUrl(webhookUrl)) return false;

  const payload = {
    event: 'application.created',
    applicationId: application.id,
    vacancy: {
      id: vacancy.id,
      title: vacancy.title,
      workFormat: vacancy.work_format,
      salaryRange: vacancy.salary_range,
    },
    candidate: {
      userId: application.user_id,
      username: application.username,
      fullName: application.full_name,
      contact: application.contact,
      experienceSummary: application.experience_summary,
      hasResumeFile: Boolean(application.resume_file_id),
      resumeFileName: application.resume_file_name,
      testTaskAnswer: application.test_task_answer,
    },
    ai: {
      score: application.ai_score,
      recommendation: application.ai_recommendation,
      summary: application.ai_summary,
      source: application.ai_source,
    },
    status: application.status,
    createdAt: application.created_at,
  };

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(8_000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return response.ok;
  } catch (error) {
    console.error(JSON.stringify({
      event: 'recruiter_webhook_forward_failed',
      error: error instanceof Error ? error.message : String(error),
    }));
    return false;
  }
}
