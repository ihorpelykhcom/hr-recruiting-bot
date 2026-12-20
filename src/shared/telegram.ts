import type { Context, InlineKeyboard, Keyboard } from 'grammy';
import type { ParseMode } from 'grammy/types';

export interface ReplyOptions {
  parse_mode?: ParseMode;
  reply_markup?: InlineKeyboard | Keyboard;
  link_preview_options?: { is_disabled?: boolean };
}

function describeError(error: unknown): string {
  if (error && typeof error === 'object') {
    const err = error as { description?: string; message?: string };
    return err.description || err.message || String(error);
  }
  return String(error);
}

export async function safeEditOrReply(
  ctx: Context,
  text: string,
  options: ReplyOptions = {},
  { edit = true }: { edit?: boolean } = {},
): Promise<unknown> {
  if (edit && ctx.callbackQuery?.message) {
    try {
      return await ctx.editMessageText(text, options as Parameters<Context['editMessageText']>[1]);
    } catch (error) {
      const desc = describeError(error);
      if (desc.includes('message is not modified')) return ctx.callbackQuery.message;
      const nonEditable =
        desc.includes("message can't be edited")
        || desc.includes('message to edit not found')
        || desc.includes('there is no text in the message to edit');
      if (!nonEditable) throw error;
    }
  }
  return ctx.reply(text, options);
}

export async function safeAnswerCallback(
  ctx: Context,
  options?: Parameters<Context['answerCallbackQuery']>[0],
): Promise<void> {
  if (!ctx.callbackQuery) return;
  try {
    await ctx.answerCallbackQuery(options);
  } catch {
  }
}

export function isAdminUser(userId: number | undefined, adminIds: number[]): boolean {
  return typeof userId === 'number' && adminIds.includes(userId);
}
