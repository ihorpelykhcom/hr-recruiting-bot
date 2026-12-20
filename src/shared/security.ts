const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function isSafeHttpsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function extractHttpsUrl(text: string): string | null {
  const trimmed = text.trim();
  if (isSafeHttpsUrl(trimmed)) return trimmed;
  const match = trimmed.match(/https:\/\/[^\s<>"]+/i);
  if (!match) return null;
  const candidate = match[0].replace(/[),.;]+$/, '');
  return isSafeHttpsUrl(candidate) ? candidate : null;
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replaceAll('"', '""')}"`;
}

export function csvRow(cells: unknown[]): string {
  return cells.map((cell) => escapeCsvCell(cell)).join(',');
}

export function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 80) || 'resume';
}
