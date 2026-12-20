import type { AiRecommendation, ApplicationStatus, WorkFormat } from '../../shared/types.ts';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'new',
  'screening',
  'interview',
  'offer',
  'rejected',
];

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  new: '🆕 Нова',
  screening: '🔎 Скрінінг',
  interview: '🤝 Інтервʼю',
  offer: '🎉 Оффер',
  rejected: '❌ Відмова',
};

export const STATUS_NOTIFY_TEXT: Partial<Record<ApplicationStatus, string>> = {
  screening: 'Вашу заявку переведено на етап детального перегляду рекрутером.',
  interview: 'Вітаємо! Рекрутер хоче запросити вас на інтервʼю. Найближчим часом з вами звʼяжуться.',
  offer: 'Чудові новини! По вашій заявці ухвалено позитивне рішення — готуємо оффер 🎉',
  rejected: 'Дякуємо за ваш час та інтерес до компанії. Наразі ми не готові рухатися далі, але збережемо ваш контакт на майбутнє.',
};

export const ALLOWED_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  new: ['screening', 'interview', 'offer', 'rejected'],
  screening: ['interview', 'offer', 'rejected'],
  interview: ['offer', 'rejected'],
  offer: ['rejected'],
  rejected: ['screening', 'interview'],
};

export const RECOMMENDATION_LABELS: Record<AiRecommendation, string> = {
  strong_hire: '🟢 Strong Hire',
  interview: '🟡 На інтервʼю',
  maybe: '🟠 Потребує перевірки',
  reject: '🔴 Низька відповідність',
};

export const WORK_FORMAT_LABELS: Record<WorkFormat, string> = {
  remote: '🌍 Remote',
  office: '🏢 Office',
  hybrid: '🔀 Hybrid',
};

export function canTransitionStatus(from: ApplicationStatus, to: ApplicationStatus): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (APPLICATION_STATUSES as string[]).includes(value);
}

export function scoreBadge(score: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  if (clamped >= 80) return `🟢 ${clamped}/100`;
  if (clamped >= 60) return `🟡 ${clamped}/100`;
  if (clamped >= 40) return `🟠 ${clamped}/100`;
  return `🔴 ${clamped}/100`;
}
