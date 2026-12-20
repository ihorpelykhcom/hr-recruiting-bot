import type { Bot } from 'grammy';
import type { AppConfig, ApplicationRow, VacancyRow } from '../../shared/types.ts';
import { buildCandidateActionKeyboard, buildCandidateDetailText } from './admin-views.ts';
import { forwardApplicationWebhook } from './webhook-forwarder.ts';

export async function notifyRecruiters(
  bot: Bot,
  config: AppConfig,
  app: ApplicationRow,
  vacancy: VacancyRow,
): Promise<void> {
  const fullApp = { ...app, vacancy_title: vacancy.title };
  const text = buildCandidateDetailText(fullApp, config.timeZone, 'Нова заявка');
  const kb = buildCandidateActionKeyboard(app.id, false);

  for (const adminId of config.adminIds) {
    try {
      await bot.api.sendMessage(adminId, text, {
        parse_mode: 'HTML',
        reply_markup: kb,
        link_preview_options: { is_disabled: true },
      });
      if (app.resume_file_id) {
        await bot.api.sendDocument(adminId, app.resume_file_id, {
          caption: `📎 Резюме до заявки #${app.id} (${app.full_name})`,
        });
      }
    } catch (error) {
      console.error(JSON.stringify({
        event: 'recruiter_notify_failed',
        adminId,
        error: error instanceof Error ? error.message : String(error),
      }));
    }
  }

  await forwardApplicationWebhook(config.recruiterWebhookUrl, fullApp, vacancy);
}
