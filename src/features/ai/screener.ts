import type { AiRecommendation, AppConfig, ScreeningResult, VacancyRow } from '../../shared/types.ts';

const AI_TIMEOUT_MS = 20_000;
const VALID_RECS: AiRecommendation[] = ['strong_hire', 'interview', 'maybe', 'reject'];

export interface ScreenCandidateInput {
  vacancy: Pick<VacancyRow, 'title' | 'skills' | 'description' | 'test_task'>;
  fullName: string;
  experienceSummary: string;
  resumeText: string | null;
  resumeFileName: string | null;
  testTaskAnswer: string | null;
}

function clampScore(value: unknown, fallback = 50): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeRecommendation(value: unknown, score: number): AiRecommendation {
  const normalized = String(value ?? '').trim().toLowerCase();
  if ((VALID_RECS as string[]).includes(normalized)) {
    return normalized as AiRecommendation;
  }
  if (score >= 82) return 'strong_hire';
  if (score >= 62) return 'interview';
  if (score >= 40) return 'maybe';
  return 'reject';
}

function cleanStringList(value: unknown, maxItems = 4): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item ?? '').trim().slice(0, 140))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function parseScreeningJson(rawContent: unknown): ScreeningResult | null {
  const cleaned = String(rawContent ?? '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();
  if (!cleaned) return null;

  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;

  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const score = clampScore(parsed.score, 50);
    const summary = typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim().slice(0, 320)
      : 'AI-оцінку сформовано на основі поданих даних кандидата.';
    return {
      score,
      summary,
      strengths: cleanStringList(parsed.strengths),
      risks: cleanStringList(parsed.risks),
      recommendation: normalizeRecommendation(parsed.recommendation, score),
      source: 'nvidia',
    };
  } catch {
    return null;
  }
}

export function scoreCandidateFallback(input: ScreenCandidateInput): ScreeningResult {
  const skills = input.vacancy.skills
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const haystack = [
    input.experienceSummary,
    input.resumeText ?? '',
    input.resumeFileName ?? '',
    input.testTaskAnswer ?? '',
  ].join(' ').toLowerCase();

  const matched = skills.filter((skill) => haystack.includes(skill.toLowerCase()));
  const missing = skills.filter((skill) => !haystack.includes(skill.toLowerCase()));
  const ratio = skills.length > 0 ? matched.length / skills.length : 0.5;

  let score = 25 + Math.round(ratio * 50);
  const strengths: string[] = [];
  const risks: string[] = [];

  if (matched.length > 0) {
    strengths.push(`Збіг ключових навичок: ${matched.slice(0, 5).join(', ')}`);
  } else {
    risks.push('У тексті заявки не знайдено прямих збігів із ключовими навичками.');
  }

  if (input.resumeText && input.resumeText.trim().length >= 80) {
    score += 8;
    strengths.push('Додано змістовний опис резюме.');
  } else if (input.resumeFileName) {
    score += 6;
    strengths.push(`Прикріплено файл резюме (${input.resumeFileName}).`);
  } else {
    risks.push('Резюме коротке або відсутнє.');
  }

  if (input.testTaskAnswer && input.testTaskAnswer.trim().length >= 20) {
    score += 10;
    strengths.push('Виконано або надано відповідь на тестове завдання.');
  } else if (input.vacancy.test_task) {
    risks.push('Тестове завдання не заповнено.');
  }

  const yearsMatch = haystack.match(/(\d+(?:[.,]\d+)?)\s*(?:рок|рік|лет|год|year|yr)/i);
  if (yearsMatch) {
    const years = Number(yearsMatch[1].replace(',', '.'));
    if (years >= 3) {
      score += 7;
      strengths.push(`Згадано релевантний досвід (${yearsMatch[0].trim()}).`);
    }
  }

  if (missing.length > 0) {
    risks.push(`Варто уточнити на інтервʼю: ${missing.slice(0, 4).join(', ')}`);
  }

  const finalScore = clampScore(score);
  const recommendation = normalizeRecommendation(null, finalScore);
  const summary = `Автоматична попередня оцінка (резервний скоринг): збіг ${matched.length} із ${skills.length || 1} навичок вакансії.`;

  return {
    score: finalScore,
    summary,
    strengths: strengths.slice(0, 4),
    risks: risks.slice(0, 4),
    recommendation,
    source: 'fallback',
  };
}

export async function screenCandidate(
  config: Pick<AppConfig, 'nvidiaApiKey' | 'aiBaseUrl' | 'aiModel' | 'backendApiUrl' | 'internalApiSecret'>,
  input: ScreenCandidateInput,
): Promise<ScreeningResult> {
  if (!config.backendApiUrl && !config.nvidiaApiKey) {
    return scoreCandidateFallback(input);
  }

  const systemPrompt = [
    'Ти — досвідчений технічний рекрутер. Оціни релевантність кандидата до вакансії.',
    'Відповідай українською мовою ТІЛЬКИ валідним JSON без markdown та пояснень:',
    '{"score":0,"summary":"1-2 речення","strengths":["..."],"risks":["..."],"recommendation":"strong_hire|interview|maybe|reject"}',
  ].join('\n');

  const userPrompt = [
    `Вакансія: ${input.vacancy.title}`,
    `Необхідні навички: ${input.vacancy.skills}`,
    `Опис: ${input.vacancy.description}`,
    input.vacancy.test_task ? `Тестове завдання: ${input.vacancy.test_task}` : '',
    '',
    `Кандидат: ${input.fullName}`,
    `Досвід і стек: ${input.experienceSummary}`,
    input.resumeText ? `Текст резюме: ${input.resumeText.slice(0, 3000)}` : '',
    input.resumeFileName ? `Файл резюме: ${input.resumeFileName}` : '',
    input.testTaskAnswer ? `Відповідь на тестове: ${input.testTaskAnswer.slice(0, 1500)}` : 'Відповідь на тестове: не надано',
  ].filter(Boolean).join('\n');

  try {
    const { callBackendAI } = await import('../../shared/ai-client.ts');
    const backendResp = await callBackendAI(
      config,
      {
        bot: 'hr-recruiting-bot',
        model: config.aiModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        maxTokens: 600,
        enableThinking: false,
      },
      AI_TIMEOUT_MS,
    );
    if (backendResp) {
      return parseScreeningJson(backendResp.content) ?? scoreCandidateFallback(input);
    }

    const response = await fetch(`${config.aiBaseUrl}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${config.nvidiaApiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: config.aiModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        max_tokens: 600,
        stream: false,
        chat_template_kwargs: { enable_thinking: false },
      }),
    });

    if (!response.ok) return scoreCandidateFallback(input);
    const data = (await response.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
    } | null;
    const raw = data?.choices?.[0]?.message?.content;
    return parseScreeningJson(raw) ?? scoreCandidateFallback(input);
  } catch {
    return scoreCandidateFallback(input);
  }
}
