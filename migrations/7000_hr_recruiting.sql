-- TalentFlow HR Recruiting Bot schema (all tables prefixed hr_*)

CREATE TABLE IF NOT EXISTS hr_processed_updates (
  update_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_vacancies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  work_format TEXT NOT NULL DEFAULT 'remote',
  salary_range TEXT NOT NULL,
  skills TEXT NOT NULL,
  description TEXT NOT NULL,
  test_task TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vacancy_id INTEGER NOT NULL REFERENCES hr_vacancies(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  username TEXT,
  full_name TEXT NOT NULL,
  contact TEXT NOT NULL,
  experience_summary TEXT NOT NULL,
  resume_text TEXT,
  resume_file_id TEXT,
  resume_file_name TEXT,
  test_task_answer TEXT,
  ai_score INTEGER NOT NULL DEFAULT 0,
  ai_summary TEXT,
  ai_strengths_json TEXT NOT NULL DEFAULT '[]',
  ai_risks_json TEXT NOT NULL DEFAULT '[]',
  ai_recommendation TEXT NOT NULL DEFAULT 'maybe',
  ai_source TEXT NOT NULL DEFAULT 'fallback',
  status TEXT NOT NULL DEFAULT 'new',
  recruiter_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_hr_applications_vacancy ON hr_applications(vacancy_id);
CREATE INDEX IF NOT EXISTS idx_hr_applications_user ON hr_applications(user_id);
CREATE INDEX IF NOT EXISTS idx_hr_applications_status ON hr_applications(status);
CREATE INDEX IF NOT EXISTS idx_hr_applications_score ON hr_applications(ai_score DESC);

CREATE TABLE IF NOT EXISTS hr_sessions (
  user_id INTEGER PRIMARY KEY,
  mode TEXT NOT NULL,
  step TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_rate_limits (
  user_id INTEGER PRIMARY KEY,
  last_ai_at INTEGER NOT NULL
);

-- Seed 3 realistic demo vacancies (idempotent)
INSERT OR IGNORE INTO hr_vacancies (id, title, work_format, salary_range, skills, description, test_task, is_active)
VALUES
  (
    1,
    'Frontend Developer (React / TypeScript)',
    'remote',
    '$2 200 – $3 200',
    'React, TypeScript, Next.js, Tailwind CSS, REST API, Git, Testing',
    'Шукаємо досвідченого Frontend-розробника для розвитку нашої HR-платформи. Ви будете створювати швидкі інтерфейси, працювати з дизайн-системою та оптимізувати Core Web Vitals.',
    'Надішліть посилання на ваш pet-проєкт або коротко опишіть, як ви оптимізуєте рендеринг великого списку (10 000+ рядків) у React.',
    1
  ),
  (
    2,
    'Telegram Bot Engineer (Node.js / CF Workers)',
    'remote',
    '$1 800 – $2 800',
    'TypeScript, Node.js, grammY, Telegraf, Cloudflare Workers, D1, SQL, Webhooks',
    'Потрібен інженер для створення production-grade Telegram-ботів із ШІ-інтеграціями, платіжними флоу та високою надійністю на edge-інфраструктурі.',
    'Опишіть коротко (3–5 речень) або дайте посилання на GitHub: як забезпечити ідемпотентність обробки Telegram webhook-оновлень?',
    1
  ),
  (
    3,
    'Product Designer (SaaS / Mobile)',
    'hybrid',
    '$2 000 – $3 000',
    'Figma, Design Systems, UX Research, Prototyping, Auto Layout, Mobile UI, Accessibility',
    'Запрошуємо Product Designer, який проєктуватиме зручні B2B/SaaS сценарії для рекрутерів і кандидатів. Важливе вміння тестувати гіпотези та працювати в тандемі з розробкою.',
    'Додайте посилання на портфоліо (Behance / Figma / сайт) або опишіть 1 кейс, де редизайн відчутно покращив конверсію.',
    1
  );
