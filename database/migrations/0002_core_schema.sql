-- Karylle CELE Exam — migration 0002: core schema

-- ------------------------------------------------------------------------------------------------
-- Users & profiles
-- ------------------------------------------------------------------------------------------------
create table users (
  id              uuid primary key default gen_random_uuid(),
  email           text not null unique check (email = lower(email) and position('@' in email) > 1),
  password_hash   text,                                   -- null when Supabase Auth owns credentials
  auth_provider   text not null default 'local' check (auth_provider in ('local', 'supabase')),
  is_owner        boolean not null default false,          -- personal-use single-owner mode
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  last_login_at   timestamptz
);
create unique index users_single_owner_idx on users (is_owner) where is_owner;
create trigger users_touch before update on users for each row execute function touch_updated_at();

create table user_profiles (
  user_id                        uuid primary key references users(id) on delete cascade,
  display_name                   text not null check (length(display_name) between 1 and 80),
  school                         text check (length(school) <= 120),
  target_exam                    text check (length(target_exam) <= 80),
  language                       text not null default 'en' check (language in ('en', 'fil')),
  theme                          text not null default 'system' check (theme in ('system', 'light', 'dark')),
  daily_goal                     integer not null default 20 check (daily_goal between 1 and 500),
  default_questions_per_session  integer not null default 40 check (default_questions_per_session between 5 and 200),
  shuffle_choices                boolean not null default true,
  updated_at                     timestamptz not null default now(),
  deleted                        boolean not null default false,
  seq                            bigint not null default 0
);
create index user_profiles_seq_idx on user_profiles (user_id, seq);
create trigger user_profiles_seq before insert or update on user_profiles for each row execute function bump_sync_seq();

create table refresh_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  token_hash    text not null unique,
  device_label  text,
  expires_at    timestamptz not null,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index refresh_tokens_user_idx on refresh_tokens (user_id);

create table user_devices (
  user_id       uuid not null references users(id) on delete cascade,
  device_id     text not null check (length(device_id) between 4 and 80),
  platform      text,
  label         text,
  last_sync_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  primary key (user_id, device_id)
);

-- ------------------------------------------------------------------------------------------------
-- Official blueprint reference data (PRC 2026 program)
-- ------------------------------------------------------------------------------------------------
create table subjects (
  code              text primary key check (code in ('SAD', 'AMSTC', 'HGE')),
  name              text not null,
  short_name        text not null,
  exam_day          smallint not null check (exam_day in (1, 2)),
  start_time        time not null,
  end_time          time not null,
  duration_minutes  integer not null check (duration_minutes > 0),
  weight_percent    numeric(5, 2) not null check (weight_percent > 0 and weight_percent <= 100),
  sort_order        smallint not null
);

create table topics (
  code          text primary key,
  subject_code  text not null references subjects(code) on delete cascade,
  name          text not null,
  scope         text not null default '',
  sort_order    smallint not null default 0
);
create index topics_subject_idx on topics (subject_code);

-- ------------------------------------------------------------------------------------------------
-- AI generation batches & usage
-- ------------------------------------------------------------------------------------------------
create table ai_generated_batches (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references users(id) on delete cascade,
  subject_code     text not null references subjects(code),
  topic_code       text references topics(code),
  difficulty       text not null,
  question_types   text[] not null default '{}',
  requested_count  integer not null check (requested_count between 1 and 50),
  generated_count  integer not null default 0,
  verified_count   integer not null default 0,
  flagged_count    integer not null default 0,
  rejected_count   integer not null default 0,
  duplicate_count  integer not null default 0,
  status           text not null default 'running' check (status in ('running', 'completed', 'partial', 'failed')),
  provider         text,
  model            text,
  error            text,
  created_at       timestamptz not null default now(),
  completed_at     timestamptz
);
create index ai_generated_batches_user_idx on ai_generated_batches (user_id, created_at desc);

create table ai_usage_logs (
  id                 bigserial primary key,
  user_id            uuid references users(id) on delete set null,
  task               text not null,
  provider           text not null check (provider in ('groq', 'gemini')),
  model              text not null,
  success            boolean not null,
  fallback_used      boolean not null default false,
  latency_ms         integer not null default 0,
  prompt_tokens      integer,
  completion_tokens  integer,
  error_code         text,
  created_at         timestamptz not null default now()
);
create index ai_usage_logs_user_idx on ai_usage_logs (user_id, created_at desc);

-- ------------------------------------------------------------------------------------------------
-- Question bank
-- ------------------------------------------------------------------------------------------------
create table questions (
  id                       uuid primary key,
  label                    text not null default 'ORIGINAL AI-GENERATED PRACTICE QUESTION'
                             check (label = 'ORIGINAL AI-GENERATED PRACTICE QUESTION'),
  subject_code             text not null references subjects(code),
  topic_code               text not null references topics(code),
  subtopic                 text not null,
  difficulty               text not null check (difficulty in ('beginner', 'intermediate', 'advanced', 'board')),
  question_type            text not null check (question_type in ('conceptual', 'computational', 'formula', 'situational', 'application', 'code')),
  stem                     text not null check (length(stem) between 10 and 4000),
  correct_choice           char(1) not null check (correct_choice in ('A', 'B', 'C', 'D')),
  formula                  text not null default '',
  learning_objective       text not null default '',
  estimated_time_seconds   integer not null check (estimated_time_seconds between 15 and 1800),
  origin                   text not null check (origin in ('template', 'seed', 'groq', 'gemini')),
  template_id              text,
  template_seed            integer,
  verification_expression  text,
  validation_status        text not null default 'pending'
                             check (validation_status in ('verified', 'verified_deterministic', 'pending', 'flagged', 'needs_review', 'rejected')),
  deterministic_check      text not null default 'not_run' check (deterministic_check in ('pass', 'fail', 'not_applicable', 'not_run')),
  gemini_check             text not null default 'not_run' check (gemini_check in ('agree', 'disagree', 'uncertain', 'unavailable', 'not_run')),
  validation_notes         text,
  validated_at             timestamptz,
  content_hash             text not null,
  owner_id                 uuid references users(id) on delete cascade,   -- null = global (seed/template bank)
  batch_id                 uuid references ai_generated_batches(id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  seq                      bigint not null default 0,
  check ((origin = 'template') = (template_id is not null))
);
create unique index questions_hash_owner_idx on questions (content_hash, coalesce(owner_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index questions_subject_topic_idx on questions (subject_code, topic_code);
create index questions_status_idx on questions (validation_status);
create index questions_owner_seq_idx on questions (owner_id, seq);
create index questions_seq_idx on questions (seq);
create trigger questions_seq before insert or update on questions for each row execute function bump_sync_seq();

create table answer_choices (
  question_id       uuid not null references questions(id) on delete cascade,
  label             char(1) not null check (label in ('A', 'B', 'C', 'D')),
  text              text not null check (length(text) between 1 and 600),
  is_correct        boolean not null,
  mistake_category  text check (mistake_category in ('conceptual', 'wrong_formula', 'arithmetic', 'unit_conversion', 'assumption', 'misinterpretation')),
  rationale         text,
  primary key (question_id, label)
);
create unique index answer_choices_one_correct_idx on answer_choices (question_id) where is_correct;

create table question_solutions (
  question_id      uuid primary key references questions(id) on delete cascade,
  steps            jsonb not null check (jsonb_typeof(steps) = 'array'),
  final_answer     text not null default '',
  explanation      text not null,
  common_mistakes  jsonb not null default '[]'::jsonb check (jsonb_typeof(common_mistakes) = 'array')
);

create table question_sources (
  id           bigserial primary key,
  question_id  uuid not null references questions(id) on delete cascade,
  position     smallint not null default 0,
  title        text not null,
  detail       text,
  url          text
);
create index question_sources_question_idx on question_sources (question_id);

create table question_validation_logs (
  id           bigserial primary key,
  question_id  uuid not null references questions(id) on delete cascade,
  validator    text not null check (validator in ('schema', 'deterministic', 'gemini', 'groq', 'human')),
  status       text not null,
  agrees       boolean,
  model        text,
  details      jsonb not null default '{}'::jsonb,
  created_by   uuid references users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index question_validation_logs_question_idx on question_validation_logs (question_id, created_at desc);

-- ------------------------------------------------------------------------------------------------
-- Examinations
-- ------------------------------------------------------------------------------------------------
create table examinations (
  id                     uuid primary key,
  user_id                uuid not null references users(id) on delete cascade,
  kind                   text not null check (kind in ('full_board', 'subject')),
  title                  text not null,
  subjects               text[] not null check (cardinality(subjects) between 1 and 3),
  questions_per_session  integer not null check (questions_per_session between 1 and 500),
  source                 text not null check (source in ('bank', 'ai', 'mixed')),
  status                 text not null check (status in ('not_started', 'in_progress', 'completed')),
  result                 jsonb,
  created_at             timestamptz not null,
  updated_at             timestamptz not null,
  completed_at           timestamptz,
  deleted                boolean not null default false,
  seq                    bigint not null default 0
);
create index examinations_user_seq_idx on examinations (user_id, seq);
create index examinations_user_created_idx on examinations (user_id, created_at desc);
create trigger examinations_seq before insert or update on examinations for each row execute function bump_sync_seq();

create table examination_sessions (
  id                uuid primary key,
  examination_id    uuid not null references examinations(id) on delete cascade,
  user_id           uuid not null references users(id) on delete cascade,
  subject_code      text not null references subjects(code),
  position          smallint not null check (position between 0 and 2),
  duration_seconds  integer not null check (duration_seconds between 60 and 28800),
  status            text not null check (status in ('not_started', 'in_progress', 'submitted', 'auto_submitted')),
  started_at        timestamptz,
  ends_at           timestamptz,
  submitted_at      timestamptz,
  current_index     integer not null default 0 check (current_index >= 0),
  created_at        timestamptz not null,
  updated_at        timestamptz not null,
  deleted           boolean not null default false,
  seq               bigint not null default 0,
  unique (examination_id, subject_code),
  check (status = 'not_started' or (started_at is not null and ends_at is not null)),
  check (ends_at is null or ends_at > started_at)
);
create index examination_sessions_user_seq_idx on examination_sessions (user_id, seq);
create trigger examination_sessions_seq before insert or update on examination_sessions for each row execute function bump_sync_seq();

create table examination_questions (
  session_id   uuid not null references examination_sessions(id) on delete cascade,
  question_id  uuid not null references questions(id),
  position     integer not null check (position >= 0),
  primary key (session_id, position),
  unique (session_id, question_id)
);

create table student_answers (
  id                  uuid primary key,
  user_id             uuid not null references users(id) on delete cascade,
  session_id          uuid not null references examination_sessions(id) on delete cascade,
  question_id         uuid not null references questions(id),
  selected_choice     char(1) check (selected_choice in ('A', 'B', 'C', 'D')),
  marked_for_review   boolean not null default false,
  time_spent_seconds  numeric(8, 1) not null default 0 check (time_spent_seconds >= 0),
  updated_at          timestamptz not null,
  deleted             boolean not null default false,
  seq                 bigint not null default 0,
  unique (session_id, question_id)
);
create index student_answers_user_seq_idx on student_answers (user_id, seq);
create trigger student_answers_seq before insert or update on student_answers for each row execute function bump_sync_seq();

-- Server-computed (authoritative) score per session.
create table examination_results (
  session_id            uuid primary key references examination_sessions(id) on delete cascade,
  examination_id        uuid not null references examinations(id) on delete cascade,
  user_id               uuid not null references users(id) on delete cascade,
  subject_code          text not null references subjects(code),
  total                 integer not null check (total >= 0),
  correct               integer not null check (correct >= 0),
  incorrect             integer not null check (incorrect >= 0),
  unanswered            integer not null check (unanswered >= 0),
  score_percent         numeric(5, 1) not null check (score_percent between 0 and 100),
  average_time_seconds  numeric(8, 1) not null default 0,
  topic_breakdown       jsonb not null default '{}'::jsonb,
  computed_at           timestamptz not null default now(),
  check (correct + incorrect + unanswered = total)
);
create index examination_results_user_idx on examination_results (user_id, computed_at desc);

-- ------------------------------------------------------------------------------------------------
-- Practice, mistakes, bookmarks, formulas
-- ------------------------------------------------------------------------------------------------
create table practice_attempts (
  id              uuid primary key,
  user_id         uuid not null references users(id) on delete cascade,
  subject_code    text references subjects(code),
  difficulty      text check (difficulty in ('beginner', 'intermediate', 'advanced', 'board')),
  question_types  text[] not null default '{}',
  topic_codes     text[] not null default '{}',
  mode            text not null check (mode in ('random', 'topic', 'mastery', 'mistakes')),
  question_ids    uuid[] not null check (cardinality(question_ids) between 1 and 200),
  answers         jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array'),
  status          text not null check (status in ('in_progress', 'completed')),
  started_at      timestamptz not null,
  completed_at    timestamptz,
  updated_at      timestamptz not null,
  deleted         boolean not null default false,
  seq             bigint not null default 0
);
create index practice_attempts_user_seq_idx on practice_attempts (user_id, seq);
create trigger practice_attempts_seq before insert or update on practice_attempts for each row execute function bump_sync_seq();

create table incorrect_questions (
  id                uuid primary key,
  user_id           uuid not null references users(id) on delete cascade,
  question_id       uuid not null references questions(id) on delete cascade,
  subject_code      text not null references subjects(code),
  topic_code        text not null references topics(code),
  last_selected     char(1) check (last_selected in ('A', 'B', 'C', 'D')),
  mistake_category  text not null check (mistake_category in ('conceptual', 'wrong_formula', 'arithmetic', 'unit_conversion', 'assumption', 'misinterpretation')),
  occurrences       integer not null default 1 check (occurrences >= 1),
  correct_streak    integer not null default 0 check (correct_streak >= 0),
  mastered          boolean not null default false,
  last_seen_at      timestamptz not null,
  mastered_at       timestamptz,
  updated_at        timestamptz not null,
  deleted           boolean not null default false,
  seq               bigint not null default 0,
  unique (user_id, question_id)
);
create index incorrect_questions_user_seq_idx on incorrect_questions (user_id, seq);
create trigger incorrect_questions_seq before insert or update on incorrect_questions for each row execute function bump_sync_seq();

create table bookmarked_questions (
  id           uuid primary key,
  user_id      uuid not null references users(id) on delete cascade,
  question_id  uuid not null references questions(id) on delete cascade,
  note         text check (length(note) <= 1000),
  created_at   timestamptz not null,
  updated_at   timestamptz not null,
  deleted      boolean not null default false,
  seq          bigint not null default 0,
  unique (user_id, question_id)
);
create index bookmarked_questions_user_seq_idx on bookmarked_questions (user_id, seq);
create trigger bookmarked_questions_seq before insert or update on bookmarked_questions for each row execute function bump_sync_seq();

create table formula_library (
  id            text primary key,
  subject_code  text not null references subjects(code),
  category      text not null,
  topic_code    text not null references topics(code),
  name          text not null,
  equation      text not null,
  variables     jsonb not null default '[]'::jsonb,
  result_unit   text not null default '',
  application   text not null default '',
  example       jsonb,
  reference     text not null default '',
  updated_at    timestamptz not null default now()
);
create index formula_library_category_idx on formula_library (category);

create table formula_favorites (
  id          uuid primary key,
  user_id     uuid not null references users(id) on delete cascade,
  formula_id  text not null references formula_library(id) on delete cascade,
  updated_at  timestamptz not null,
  deleted     boolean not null default false,
  seq         bigint not null default 0,
  unique (user_id, formula_id)
);
create index formula_favorites_user_seq_idx on formula_favorites (user_id, seq);
create trigger formula_favorites_seq before insert or update on formula_favorites for each row execute function bump_sync_seq();

-- ------------------------------------------------------------------------------------------------
-- AI tutor
-- ------------------------------------------------------------------------------------------------
create table ai_tutor_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  title       text not null default 'New conversation',
  language    text not null default 'en' check (language in ('en', 'fil')),
  question_id uuid references questions(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted     boolean not null default false
);
create index ai_tutor_conversations_user_idx on ai_tutor_conversations (user_id, updated_at desc);

create table ai_tutor_messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references ai_tutor_conversations(id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null,
  provider         text check (provider in ('groq', 'gemini')),
  model            text,
  verification     jsonb,
  created_at       timestamptz not null default now()
);
create index ai_tutor_messages_conversation_idx on ai_tutor_messages (conversation_id, created_at);

-- ------------------------------------------------------------------------------------------------
-- Study progress (server-derived per-topic mastery) and sync bookkeeping
-- ------------------------------------------------------------------------------------------------
create table study_progress (
  user_id          uuid not null references users(id) on delete cascade,
  topic_code       text not null references topics(code),
  subject_code     text not null references subjects(code),
  answered         integer not null default 0 check (answered >= 0),
  correct          integer not null default 0 check (correct >= 0 and correct <= answered),
  accuracy         numeric(5, 1) not null default 0,
  mastery          text not null default 'not_started' check (mastery in ('not_started', 'learning', 'developing', 'proficient', 'mastered')),
  last_studied_at  timestamptz,
  updated_at       timestamptz not null default now(),
  seq              bigint not null default 0,
  primary key (user_id, topic_code)
);
create index study_progress_user_seq_idx on study_progress (user_id, seq);
create trigger study_progress_seq before insert or update on study_progress for each row execute function bump_sync_seq();

-- Idempotency log: a mutation id is applied at most once.
create table sync_mutations (
  mutation_id  uuid primary key,
  user_id      uuid not null references users(id) on delete cascade,
  entity       text not null,
  record_id    uuid not null,
  status       text not null check (status in ('applied', 'stale', 'rejected', 'duplicate')),
  device_id    text,
  received_at  timestamptz not null default now()
);
create index sync_mutations_user_idx on sync_mutations (user_id, received_at desc);
