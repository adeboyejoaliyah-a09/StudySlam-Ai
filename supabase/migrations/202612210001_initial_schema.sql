create extension if not exists "pgcrypto";

create type public.user_role as enum ('student', 'admin');
create type public.processing_status as enum ('uploaded', 'extracting', 'analyzing', 'completed', 'failed');
create type public.question_type as enum ('multiple_choice', 'true_false', 'fill_in_gap', 'short_answer', 'theory', 'calculation');
create type public.approval_status as enum ('draft', 'pending', 'approved', 'rejected');
create type public.exam_status as enum ('draft', 'published', 'closed');
create type public.attempt_status as enum ('in_progress', 'submitted', 'expired');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role public.user_role not null default 'student',
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  course_code text not null unique,
  course_title text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table public.course_topics (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  topic_name text not null,
  description text not null default '',
  unique(course_id, topic_name)
);

create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text not null default '',
  session_date date,
  created_by uuid not null references public.profiles(id)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  reading_session_id uuid references public.reading_sessions(id) on delete set null,
  filename text not null,
  file_url text not null,
  document_type text not null,
  processing_status public.processing_status not null default 'uploaded',
  processing_error text,
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  content text not null,
  page_number integer
);

create table public.document_analysis (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  extracted_topics jsonb not null default '[]'::jsonb,
  important_concepts jsonb not null default '[]'::jsonb,
  key_formulas jsonb not null default '[]'::jsonb,
  analysis_summary text not null default '',
  created_at timestamptz not null default now()
);

create table public.question_patterns (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  topic_id uuid references public.course_topics(id) on delete set null,
  question_type public.question_type not null,
  difficulty text not null,
  frequency integer not null default 1,
  pattern_description text not null
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  topic_id uuid references public.course_topics(id) on delete set null,
  question_text text not null,
  question_type public.question_type not null,
  options jsonb,
  correct_answer text not null,
  explanation text not null,
  difficulty text not null,
  marks integer not null check (marks > 0),
  source_document_id uuid references public.documents(id),
  approval_status public.approval_status not null default 'draft',
  created_at timestamptz not null default now()
);

create table public.examinations (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  reading_session_id uuid references public.reading_sessions(id) on delete set null,
  title text not null,
  description text not null default '',
  duration_minutes integer not null check (duration_minutes > 0),
  total_marks integer not null default 0,
  status public.exam_status not null default 'draft',
  start_time timestamptz,
  end_time timestamptz,
  created_by uuid not null references public.profiles(id),
  randomise_order boolean not null default false
);

create table public.examination_questions (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  question_order integer not null,
  marks integer not null check (marks > 0),
  unique(examination_id, question_id),
  unique(examination_id, question_order)
);

create table public.examination_attempts (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  score numeric(8,2) not null default 0,
  percentage numeric(5,2) not null default 0,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status public.attempt_status not null default 'in_progress',
  unique(examination_id, student_id)
);

create table public.student_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.examination_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  answer text not null default '',
  marks_awarded numeric(8,2) not null default 0,
  is_correct boolean,
  feedback text,
  confidence numeric(3,2),
  needs_review boolean not null default false,
  unique(attempt_id, question_id)
);

create table public.leaderboard_scores (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete cascade,
  reading_session_id uuid references public.reading_sessions(id) on delete cascade,
  examination_id uuid references public.examinations(id) on delete cascade,
  points numeric(12,2) not null,
  created_at timestamptz not null default now()
);

create index on public.documents(course_id, processing_status);
create index on public.questions(course_id, approval_status);
create index on public.examinations(course_id, status);
create index on public.examination_attempts(examination_id, student_id, status);
create index on public.student_answers(attempt_id);
create index on public.leaderboard_scores(course_id, points desc);

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.course_topics enable row level security;
alter table public.reading_sessions enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.document_analysis enable row level security;
alter table public.question_patterns enable row level security;
alter table public.questions enable row level security;
alter table public.examinations enable row level security;
alter table public.examination_questions enable row level security;
alter table public.examination_attempts enable row level security;
alter table public.student_answers enable row level security;
alter table public.leaderboard_scores enable row level security;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (
  select 1 from public.profiles where id = auth.uid() and role = 'admin'
) $$;

create policy "profiles read own or admin" on public.profiles for select
using (id = auth.uid() or public.is_admin());
create policy "profiles update own profile" on public.profiles for update
using (id = auth.uid())
with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));

create policy "courses readable" on public.courses for select to authenticated using (true);
create policy "courses admin write" on public.courses for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "topics readable" on public.course_topics for select to authenticated using (true);
create policy "topics admin write" on public.course_topics for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "sessions readable" on public.reading_sessions for select to authenticated using (true);
create policy "sessions admin write" on public.reading_sessions for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "documents admin read" on public.documents for select to authenticated using (public.is_admin());
create policy "documents admin write" on public.documents for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "chunks admin read" on public.document_chunks for select to authenticated using (public.is_admin());
create policy "chunks admin write" on public.document_chunks for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "analysis admin read" on public.document_analysis for select to authenticated using (public.is_admin());
create policy "analysis admin write" on public.document_analysis for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "patterns admin read" on public.question_patterns for select to authenticated using (public.is_admin());
create policy "patterns admin write" on public.question_patterns for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "approved questions readable" on public.questions for select to authenticated
using (approval_status = 'approved' or public.is_admin());
create policy "questions admin write" on public.questions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "published exams readable" on public.examinations for select to authenticated
using (status = 'published' or public.is_admin());
create policy "exams admin write" on public.examinations for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "exam questions readable" on public.examination_questions for select to authenticated
using (exists (select 1 from public.examinations e where e.id = examination_id and (e.status = 'published' or public.is_admin())));
create policy "exam questions admin write" on public.examination_questions for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "own attempts" on public.examination_attempts for select to authenticated
using (student_id = auth.uid() or public.is_admin());
create policy "student start attempt" on public.examination_attempts for insert to authenticated
with check (student_id = auth.uid());
create policy "student update own attempt" on public.examination_attempts for update to authenticated
using (student_id = auth.uid()) with check (student_id = auth.uid());

create policy "own answers" on public.student_answers for select to authenticated
using (exists (select 1 from public.examination_attempts a where a.id = attempt_id and (a.student_id = auth.uid() or public.is_admin())));
create policy "student answer write" on public.student_answers for all to authenticated
using (exists (select 1 from public.examination_attempts a where a.id = attempt_id and a.student_id = auth.uid()))
with check (exists (select 1 from public.examination_attempts a where a.id = attempt_id and a.student_id = auth.uid()));

create policy "leaderboard readable" on public.leaderboard_scores for select to authenticated using (true);
create policy "leaderboard admin write" on public.leaderboard_scores for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    'student'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academic-documents',
  'academic-documents',
  false,
  26214400,
  array['application/pdf']
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "admins manage academic documents"
on storage.objects for all to authenticated
using (bucket_id = 'academic-documents' and public.is_admin())
with check (bucket_id = 'academic-documents' and public.is_admin());
