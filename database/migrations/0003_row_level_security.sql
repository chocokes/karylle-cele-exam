-- Karylle CELE Exam — migration 0003: Supabase Row Level Security
-- The Node backend connects with the database owner / service role (RLS bypass) and enforces
-- user scoping in every query. These policies protect the data if the Supabase REST/Realtime APIs
-- are ever used directly with a user's JWT: every user can only see and change their own rows.

alter table users                    enable row level security;
alter table user_profiles            enable row level security;
alter table refresh_tokens           enable row level security;
alter table user_devices             enable row level security;
alter table subjects                 enable row level security;
alter table topics                   enable row level security;
alter table ai_generated_batches     enable row level security;
alter table ai_usage_logs            enable row level security;
alter table questions                enable row level security;
alter table answer_choices           enable row level security;
alter table question_solutions       enable row level security;
alter table question_sources         enable row level security;
alter table question_validation_logs enable row level security;
alter table examinations             enable row level security;
alter table examination_sessions     enable row level security;
alter table examination_questions    enable row level security;
alter table student_answers          enable row level security;
alter table examination_results      enable row level security;
alter table practice_attempts        enable row level security;
alter table incorrect_questions      enable row level security;
alter table bookmarked_questions     enable row level security;
alter table formula_library          enable row level security;
alter table formula_favorites        enable row level security;
alter table ai_tutor_conversations   enable row level security;
alter table ai_tutor_messages        enable row level security;
alter table study_progress           enable row level security;
alter table sync_mutations           enable row level security;

-- Policies and grants for Supabase's API role `authenticated`. On plain PostgreSQL hosts where that role
-- does not exist (see migration 0001) they are skipped; RLS stays enabled, and the backend, as table owner,
-- enforces per-user access in every query.
do $rls$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    raise notice 'Role authenticated not found: RLS policies and grants for the Supabase API skipped.';
    return;
  end if;
  execute $policies$
-- Reference data: readable by signed-in users only.
create policy subjects_read on subjects for select to authenticated using (true);
create policy topics_read on topics for select to authenticated using (true);
create policy formula_library_read on formula_library for select to authenticated using (true);

-- Own account rows.
create policy users_self on users for select to authenticated using (id = auth.uid());
create policy user_profiles_self on user_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy user_devices_self on user_devices for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- refresh_tokens: no policy → never accessible through the public API.

-- Question bank: global questions (owner_id is null) are readable by all signed-in users;
-- user-generated questions are private to their owner.
create policy questions_read on questions for select to authenticated
  using (owner_id is null or owner_id = auth.uid());
create policy questions_write_own on questions for insert to authenticated with check (owner_id = auth.uid());
create policy questions_update_own on questions for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy answer_choices_read on answer_choices for select to authenticated using (
  exists (select 1 from questions q where q.id = question_id and (q.owner_id is null or q.owner_id = auth.uid())));
create policy question_solutions_read on question_solutions for select to authenticated using (
  exists (select 1 from questions q where q.id = question_id and (q.owner_id is null or q.owner_id = auth.uid())));
create policy question_sources_read on question_sources for select to authenticated using (
  exists (select 1 from questions q where q.id = question_id and (q.owner_id is null or q.owner_id = auth.uid())));
create policy question_validation_logs_read on question_validation_logs for select to authenticated using (
  exists (select 1 from questions q where q.id = question_id and (q.owner_id is null or q.owner_id = auth.uid())));

-- Per-user records.
create policy ai_generated_batches_own on ai_generated_batches for select to authenticated using (user_id = auth.uid());
create policy ai_usage_logs_own on ai_usage_logs for select to authenticated using (user_id = auth.uid());
create policy examinations_own on examinations for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy examination_sessions_own on examination_sessions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy examination_questions_own on examination_questions for select to authenticated using (
  exists (select 1 from examination_sessions s where s.id = session_id and s.user_id = auth.uid()));
create policy student_answers_own on student_answers for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy examination_results_own on examination_results for select to authenticated using (user_id = auth.uid());
create policy practice_attempts_own on practice_attempts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy incorrect_questions_own on incorrect_questions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy bookmarked_questions_own on bookmarked_questions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy formula_favorites_own on formula_favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ai_tutor_conversations_own on ai_tutor_conversations for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ai_tutor_messages_own on ai_tutor_messages for select to authenticated using (
  exists (select 1 from ai_tutor_conversations c where c.id = conversation_id and c.user_id = auth.uid()));
create policy study_progress_own on study_progress for select to authenticated using (user_id = auth.uid());
create policy sync_mutations_own on sync_mutations for select to authenticated using (user_id = auth.uid());

-- Table privileges for the API roles (RLS still applies on top of these).
grant usage on schema public to authenticated;
grant select on subjects, topics, formula_library, questions, answer_choices, question_solutions,
  question_sources, question_validation_logs, examination_results, study_progress, sync_mutations,
  ai_generated_batches, ai_usage_logs, users, examination_questions, ai_tutor_messages to authenticated;
grant insert, update, delete on user_profiles, user_devices, examinations, examination_sessions, student_answers,
  practice_attempts, incorrect_questions, bookmarked_questions, formula_favorites, ai_tutor_conversations to authenticated;
grant select on user_profiles, user_devices, examinations, examination_sessions, student_answers,
  practice_attempts, incorrect_questions, bookmarked_questions, formula_favorites, ai_tutor_conversations to authenticated;
grant insert, update on questions to authenticated;
  $policies$;
end
$rls$;
