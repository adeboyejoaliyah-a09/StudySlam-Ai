alter table public.profiles
  add column if not exists school text,
  add column if not exists faculty text,
  add column if not exists department text,
  add column if not exists academic_level text,
  add column if not exists onboarding_completed boolean not null default false;

create table if not exists public.registration_documents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  filename text not null,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  extracted_courses jsonb not null default '[]'::jsonb,
  processing_status text not null default 'completed'
    check (processing_status in ('uploaded', 'processing', 'completed', 'failed')),
  processing_error text,
  created_at timestamptz not null default now()
);

create table if not exists public.student_courses (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  registration_document_id uuid references public.registration_documents(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(student_id, course_id)
);

alter table public.documents
  add column if not exists mime_type text not null default 'application/pdf',
  add column if not exists processing_started_at timestamptz,
  add column if not exists processed_at timestamptz;

alter table public.document_analysis
  add column if not exists detected_questions jsonb not null default '[]'::jsonb,
  add column if not exists question_patterns jsonb not null default '[]'::jsonb;

alter table public.questions
  add column if not exists owner_id uuid references public.profiles(id) on delete cascade;

alter table public.examinations
  add column if not exists owner_id uuid references public.profiles(id) on delete cascade;

create table if not exists public.course_assistant_messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.student_activity (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete cascade,
  activity_type text not null,
  description text not null,
  reference_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists student_courses_student_idx on public.student_courses(student_id);
create index if not exists student_courses_course_idx on public.student_courses(course_id);
create index if not exists registration_documents_student_idx on public.registration_documents(student_id, created_at desc);
create index if not exists documents_uploader_course_idx on public.documents(uploaded_by, course_id, created_at desc);
create index if not exists assistant_messages_student_course_idx on public.course_assistant_messages(student_id, course_id, created_at desc);
create index if not exists student_activity_student_date_idx on public.student_activity(student_id, created_at desc);
create unique index if not exists leaderboard_exam_student_unique
  on public.leaderboard_scores(examination_id, student_id);

create or replace function public.is_enrolled_in_course(target_course_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.student_courses
    where student_id = auth.uid() and course_id = target_course_id
  )
$$;

create policy "course members add topics" on public.course_topics
for insert to authenticated with check (
  public.is_admin() or public.is_enrolled_in_course(course_id)
);

alter table public.registration_documents enable row level security;
alter table public.student_courses enable row level security;
alter table public.course_assistant_messages enable row level security;
alter table public.student_activity enable row level security;

drop policy if exists "registration documents self read" on public.registration_documents;
create policy "registration documents self read" on public.registration_documents
for select to authenticated using (student_id = auth.uid() or public.is_admin());
drop policy if exists "registration documents self insert" on public.registration_documents;
create policy "registration documents self insert" on public.registration_documents
for insert to authenticated with check (student_id = auth.uid());
drop policy if exists "registration documents self update" on public.registration_documents;
create policy "registration documents self update" on public.registration_documents
for update to authenticated using (student_id = auth.uid())
with check (student_id = auth.uid());
drop policy if exists "registration documents self delete" on public.registration_documents;
create policy "registration documents self delete" on public.registration_documents
for delete to authenticated using (student_id = auth.uid() or public.is_admin());

drop policy if exists "student courses own read" on public.student_courses;
create policy "student courses own read" on public.student_courses
for select to authenticated using (student_id = auth.uid() or public.is_admin());
drop policy if exists "student courses own insert" on public.student_courses;
create policy "student courses own insert" on public.student_courses
for insert to authenticated with check (student_id = auth.uid());
drop policy if exists "student courses own delete" on public.student_courses;
create policy "student courses own delete" on public.student_courses
for delete to authenticated using (student_id = auth.uid() or public.is_admin());

drop policy if exists "documents admin read" on public.documents;
drop policy if exists "documents admin write" on public.documents;
create policy "course members read documents" on public.documents
for select to authenticated using (
  public.is_admin()
  or (
    public.is_enrolled_in_course(course_id)
    and (
      uploaded_by = auth.uid()
      or exists (select 1 from public.profiles p where p.id = uploaded_by and p.role = 'admin')
    )
  )
);
create policy "course members add own documents" on public.documents
for insert to authenticated with check (
  public.is_admin()
  or (uploaded_by = auth.uid() and public.is_enrolled_in_course(course_id))
);
create policy "course members update own documents" on public.documents
for update to authenticated using (
  public.is_admin()
  or (uploaded_by = auth.uid() and public.is_enrolled_in_course(course_id))
) with check (
  public.is_admin()
  or (uploaded_by = auth.uid() and public.is_enrolled_in_course(course_id))
);
create policy "course members delete own documents" on public.documents
for delete to authenticated using (
  public.is_admin()
  or (uploaded_by = auth.uid() and public.is_enrolled_in_course(course_id))
);

drop policy if exists "chunks admin read" on public.document_chunks;
drop policy if exists "chunks admin write" on public.document_chunks;
create policy "course members read document chunks" on public.document_chunks
for select to authenticated using (
  public.is_admin()
  or exists (
    select 1 from public.documents d
    where d.id = document_id and public.is_enrolled_in_course(d.course_id)
      and (
        d.uploaded_by = auth.uid()
        or exists (select 1 from public.profiles p where p.id = d.uploaded_by and p.role = 'admin')
      )
  )
);
create policy "document owners write chunks" on public.document_chunks
for all to authenticated
using (
  public.is_admin()
  or exists (select 1 from public.documents d where d.id = document_id and d.uploaded_by = auth.uid())
)
with check (
  public.is_admin()
  or exists (select 1 from public.documents d where d.id = document_id and d.uploaded_by = auth.uid())
);

drop policy if exists "analysis admin read" on public.document_analysis;
drop policy if exists "analysis admin write" on public.document_analysis;
create policy "course members read document analysis" on public.document_analysis
for select to authenticated using (
  public.is_admin()
  or exists (
    select 1 from public.documents d
    where d.id = document_id and public.is_enrolled_in_course(d.course_id)
      and (
        d.uploaded_by = auth.uid()
        or exists (select 1 from public.profiles p where p.id = d.uploaded_by and p.role = 'admin')
      )
  )
);
create policy "document owners write analysis" on public.document_analysis
for all to authenticated
using (
  public.is_admin()
  or exists (select 1 from public.documents d where d.id = document_id and d.uploaded_by = auth.uid())
)
with check (
  public.is_admin()
  or exists (select 1 from public.documents d where d.id = document_id and d.uploaded_by = auth.uid())
);

create policy "course members add question patterns" on public.question_patterns
for insert to authenticated with check (
  public.is_admin() or public.is_enrolled_in_course(course_id)
);

drop policy if exists "questions admin write" on public.questions;
create policy "question owners read own questions" on public.questions
for select to authenticated using (owner_id = auth.uid());
create policy "question owners manage own questions" on public.questions
for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "admin manages questions" on public.questions
for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke select on public.questions from anon, authenticated;
grant select (
  id, course_id, topic_id, question_text, question_type, options,
  difficulty, marks, source_document_id, approval_status, created_at, owner_id
) on public.questions to authenticated;

drop policy if exists "published exams readable" on public.examinations;
drop policy if exists "exams admin write" on public.examinations;
create policy "published or owned exams readable" on public.examinations
for select to authenticated using (status = 'published' or public.is_admin() or owner_id = auth.uid());
create policy "exam owners manage own exams" on public.examinations
for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "admin manages exams" on public.examinations
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "exam questions admin write" on public.examination_questions;
create policy "exam owners manage own question links" on public.examination_questions
for all to authenticated using (
  exists (select 1 from public.examinations e where e.id = examination_id and e.owner_id = auth.uid())
) with check (
  exists (select 1 from public.examinations e where e.id = examination_id and e.owner_id = auth.uid())
);
create policy "admin manages exam question links" on public.examination_questions
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "student update own attempt" on public.examination_attempts;
revoke update on public.examination_attempts from authenticated;

drop policy if exists "own answers" on public.student_answers;
drop policy if exists "student answer write" on public.student_answers;
revoke insert, update, delete on public.student_answers from authenticated;
grant insert (attempt_id, question_id, answer) on public.student_answers to authenticated;
grant update (answer) on public.student_answers to authenticated;
create policy "students read own answers" on public.student_answers
for select to authenticated using (
  exists (select 1 from public.examination_attempts a where a.id = attempt_id and (a.student_id = auth.uid() or public.is_admin()))
);
create policy "students save answers during own attempt" on public.student_answers
for insert to authenticated with check (
  exists (
    select 1 from public.examination_attempts a
    join public.examination_questions eq on eq.examination_id = a.examination_id
    where a.id = attempt_id and a.student_id = auth.uid()
      and a.status = 'in_progress' and eq.question_id = public.student_answers.question_id
  )
);
create policy "students update answers during own attempt" on public.student_answers
for update to authenticated using (
  exists (
    select 1 from public.examination_attempts a
    join public.examination_questions eq on eq.examination_id = a.examination_id
    where a.id = attempt_id and a.student_id = auth.uid()
      and a.status = 'in_progress' and eq.question_id = public.student_answers.question_id
  )
) with check (
  exists (
    select 1 from public.examination_attempts a
    join public.examination_questions eq on eq.examination_id = a.examination_id
    where a.id = attempt_id and a.student_id = auth.uid()
      and a.status = 'in_progress' and eq.question_id = public.student_answers.question_id
  )
);

revoke insert, update on public.examination_attempts from authenticated;
grant insert (examination_id, student_id) on public.examination_attempts to authenticated;

update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
where id = 'academic-documents';

drop policy if exists "admins manage academic documents" on storage.objects;
create policy "admins manage academic documents" on storage.objects
for all to authenticated using (
  bucket_id = 'academic-documents' and public.is_admin()
) with check (
  bucket_id = 'academic-documents' and public.is_admin()
);
create policy "students manage files in own folder" on storage.objects
for all to authenticated using (
  bucket_id = 'academic-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
) with check (
  bucket_id = 'academic-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "students read own assistant messages" on public.course_assistant_messages
for select to authenticated using (student_id = auth.uid() or public.is_admin());
create policy "students add own assistant messages" on public.course_assistant_messages
for insert to authenticated with check (
  student_id = auth.uid() and public.is_enrolled_in_course(course_id)
);
create policy "students read own activity" on public.student_activity
for select to authenticated using (student_id = auth.uid() or public.is_admin());
create policy "students add own activity" on public.student_activity
for insert to authenticated with check (student_id = auth.uid());
