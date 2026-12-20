const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const TELEGRAM_MESSAGE_LIMIT = 4096;

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ENTITIES[ch] ?? ch);
}

export function truncatePlainText(value: unknown, maxLength: number): string {
  const text = String(value ?? '');
  if (maxLength <= 0) return '';
  const codePoints = Array.from(text);
  if (codePoints.length <= maxLength) return text;
  if (maxLength === 1) return '…';
  return `${codePoints.slice(0, maxLength - 1).join('')}…`;
}

/**
 * Slices plain text and escapes HTML so the final string fits within maxLength.
 */
export function safeHtmlTruncate(rawText: unknown, maxLength = TELEGRAM_MESSAGE_LIMIT): string {
  const text = String(rawText ?? '');
  if (maxLength <= 0) return '';
  const codePoints = Array.from(text);
  let len = Math.min(codePoints.length, maxLength);
  while (len > 0) {
    const slice = len < codePoints.length
      ? `${codePoints.slice(0, Math.max(0, len - 1)).join('')}…`
      : text;
    const escaped = escapeHtml(slice);
    if (escaped.length <= maxLength) return escaped;
    const ratio = maxLength / escaped.length;
    len = Math.max(0, Math.min(len - 1, Math.floor(len * ratio)));
  }
  return '';
}

/**
 * Clamps a pre-formatted HTML message to Telegram's 4096-character limit safely.
 */
export function clampTelegramMessage(html: string, maxLength = TELEGRAM_MESSAGE_LIMIT): string {
  if (html.length <= maxLength) return html;
  const suffix = '\n…';
  const cut = html.slice(0, Math.max(0, maxLength - suffix.length));
  const safeCut = cut.replace(/&[a-zA-Z0-9#]*$/, '').replace(/<[^>]*$/, '');
  return `${safeCut}${suffix}`;
}

export function formatList(items: string[], fallback = '—'): string {
  const cleaned = items.map((item) => item.trim()).filter(Boolean);
  if (!cleaned.length) return fallback;
  return cleaned.map((item) => `• ${escapeHtml(truncatePlainText(item, 140))}`).join('\n');
}
