import assert from 'node:assert/strict';
import test from 'node:test';
import { parseScreeningJson, scoreCandidateFallback } from '../src/features/ai/screener.ts';
import { buildApplicationsCsv } from '../src/features/hr/csv.ts';
import { canTransitionStatus, scoreBadge } from '../src/features/hr/status.ts';
import { clampTelegramMessage, escapeHtml, safeHtmlTruncate, truncatePlainText } from '../src/shared/html.ts';
import { csvRow, escapeCsvCell, extractHttpsUrl, isSafeHttpsUrl } from '../src/shared/security.ts';
import type { ApplicationRow } from '../src/shared/types.ts';

test('scoreCandidateFallback scores strong matching candidate higher than weak one', () => {
  const vacancy = {
    title: 'Telegram Bot Engineer',
    skills: 'TypeScript, Node.js, grammY, Cloudflare Workers, SQL',
    description: 'Build production bots',
    test_task: 'Describe idempotency',
  };

  const strong = scoreCandidateFallback({
    vacancy,
    fullName: 'Олег',
    experienceSummary: '4 роки досвіду з TypeScript, Node.js, grammY та Cloudflare Workers.',
    resumeText: 'Працював із SQL, D1, webhooks, Redis та production-ботами для e-commerce і SaaS компаній понад 4 роки.',
    resumeFileName: null,
    testTaskAnswer: 'Зберігаю update_id у D1 через INSERT OR IGNORE для повної ідемпотентності.',
  });

  const weak = scoreCandidateFallback({
    vacancy,
    fullName: 'Іван',
    experienceSummary: 'Початківець, без комерційного досвіду.',
    resumeText: null,
    resumeFileName: null,
    testTaskAnswer: null,
  });

  assert.equal(strong.source, 'fallback');
  assert.ok(strong.score >= 80, `Expected strong score >= 80, got ${strong.score}`);
  assert.equal(strong.recommendation, 'strong_hire');
  assert.ok(weak.score < 50, `Expected weak score < 50, got ${weak.score}`);
  assert.ok(strong.score > weak.score + 30);
});

test('parseScreeningJson parses fenced JSON, strips <think>, and clamps score', () => {
  const raw = `<think>internal reasoning</think>
\`\`\`json
{
  "score": 142,
  "summary": "Дуже сильний кандидат",
  "strengths": ["TypeScript", "grammY"],
  "risks": ["Немає досвіду з D1"],
  "recommendation": "strong_hire"
}
\`\`\``;
  const parsed = parseScreeningJson(raw);
  assert.ok(parsed);
  assert.equal(parsed.score, 100);
  assert.equal(parsed.recommendation, 'strong_hire');
  assert.equal(parsed.source, 'nvidia');
  assert.deepEqual(parsed.strengths, ['TypeScript', 'grammY']);

  const negative = parseScreeningJson('{"score": -15, "recommendation": "unknown"}');
  assert.ok(negative);
  assert.equal(negative.score, 0);
  assert.equal(negative.recommendation, 'reject');

  assert.equal(parseScreeningJson('not json at all'), null);
});

test('status transitions validate allowed paths and reject invalid ones', () => {
  assert.equal(canTransitionStatus('new', 'screening'), true);
  assert.equal(canTransitionStatus('new', 'interview'), true);
  assert.equal(canTransitionStatus('interview', 'offer'), true);
  assert.equal(canTransitionStatus('offer', 'new'), false);
  assert.equal(canTransitionStatus('offer', 'screening'), false);
  assert.equal(canTransitionStatus('rejected', 'offer'), false);
  assert.equal(canTransitionStatus('new', 'new'), false);
  assert.equal(scoreBadge(120), '🟢 100/100');
  assert.equal(scoreBadge(65), '🟡 65/100');
});

test('escapeCsvCell and buildApplicationsCsv neutralize spreadsheet formulas', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(escapeCsvCell('+380991234567'), `"'+380991234567"`);
  assert.equal(escapeCsvCell('-cmd'), `"'-cmd"`);
  assert.equal(escapeCsvCell('@evil'), `"'@evil"`);
  assert.equal(escapeCsvCell('Normal "quoted"\nline'), '"Normal ""quoted"" line"');
  assert.equal(csvRow(['ok', '=1+1']), `"ok","'=1+1"`);

  const sample: ApplicationRow = {
    id: 1,
    vacancy_id: 2,
    vacancy_title: 'Frontend Developer',
    user_id: 42,
    username: 'dev',
    full_name: '=HYPERLINK("http://evil")',
    contact: '+380501112233',
    experience_summary: 'React 3 years',
    resume_text: null,
    resume_file_id: null,
    resume_file_name: 'cv.pdf',
    test_task_answer: 'https://github.com/example',
    ai_score: 84,
    ai_summary: 'Good fit',
    ai_strengths_json: '[]',
    ai_risks_json: '[]',
    ai_recommendation: 'strong_hire',
    ai_source: 'fallback',
    status: 'new',
    recruiter_note: null,
    created_at: '2026-12-20 12:00:00',
    updated_at: '2026-12-20 12:00:00',
  };
  const csv = buildApplicationsCsv([sample]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"")"`));
});

test('isSafeHttpsUrl and extractHttpsUrl enforce safe https links', () => {
  assert.equal(isSafeHttpsUrl('https://github.com/ihorpelykh'), true);
  assert.equal(isSafeHttpsUrl('http://github.com/ihorpelykh'), false);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('https://user:pass@example.com'), false);
  assert.equal(extractHttpsUrl('Ось портфоліо: https://behance.net/demo.'), 'https://behance.net/demo');
  assert.equal(extractHttpsUrl('Тільки http://insecure.example'), null);
});

test('HTML escaping and truncation slice plain text before escaping', () => {
  assert.equal(escapeHtml('<script>"a" & \'b\'</script>'), '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
  assert.equal(truncatePlainText('Привіт світе', 7), 'Привіт…');
  const heavy = '<>&"\''.repeat(50);
  const safe = safeHtmlTruncate(heavy, 40);
  assert.ok(safe.length <= 40, `Expected length <= 40, got ${safe.length}`);
  assert.equal(/&[a-zA-Z0-9#]*$/.test(safe), false, 'Should never end with a broken HTML entity');

  const huge = `${'a'.repeat(4090)}&amp;${'b'.repeat(20)}`;
  const clamped = clampTelegramMessage(huge, 4096);
  assert.ok(clamped.length <= 4096);
  assert.equal(/&[a-zA-Z0-9#]*$/.test(clamped), false);
});
