import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";

export default async function StudentDashboard() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("full_name,role,onboarding_completed,school,faculty,department,academic_level")
    .eq("id", user.id).single();
  if (profileError || !profile) throw new Error(`Could not load student profile: ${profileError?.message ?? "Profile not found"}`);
  if (profile.role === "admin") redirect("/admin");
  if (!profile.onboarding_completed) redirect("/onboarding");

  const { data: enrollments, error: enrollmentError } = await supabase.from("student_courses")
    .select("course_id").eq("student_id", user.id);
  if (enrollmentError) throw new Error(`Could not load course registrations: ${enrollmentError.message}`);
  const courseIds = enrollments?.map((row) => row.course_id) ?? [];
  const [courseResult, attemptsResult, documentResult, activityResult, examResult] = await Promise.all([
    courseIds.length
      ? supabase.from("courses").select("id,course_code,course_title").in("id", courseIds).order("course_code")
      : Promise.resolve({ data: [], error: null }),
    supabase.from("examination_attempts").select("id,score,percentage,status,submitted_at,examinations(title,course_id)").eq("student_id", user.id).order("submitted_at", { ascending: false }),
    courseIds.length
      ? supabase.from("documents").select("id,filename,course_id,processing_status,created_at").in("course_id", courseIds).order("created_at", { ascending: false }).limit(6)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("student_activity").select("id,activity_type,description,created_at").eq("student_id", user.id).order("created_at", { ascending: false }).limit(6),
    courseIds.length
      ? supabase.from("examinations").select("id", { count: "exact", head: true }).eq("status", "published").in("course_id", courseIds)
      : Promise.resolve({ count: 0, error: null }),
  ]);
  if (courseResult.error) throw new Error(courseResult.error.message);
  if (attemptsResult.error) throw new Error(attemptsResult.error.message);
  if (documentResult.error) throw new Error(documentResult.error.message);
  if (activityResult.error) throw new Error(activityResult.error.message);
  if (examResult.error) throw new Error(examResult.error.message);

  const courses = courseResult.data ?? [];
  const attempts = attemptsResult.data ?? [];
  const completed = attempts.filter((attempt) => attempt.status === "submitted");
  const average = completed.length
    ? completed.reduce((sum, attempt) => sum + Number(attempt.percentage), 0) / completed.length
    : 0;
  const best = completed.length ? Math.max(...completed.map((attempt) => Number(attempt.percentage))) : null;
  const recent = [
    ...(activityResult.data ?? []).map((item) => ({
      id: item.id, description: item.description, created_at: item.created_at,
    })),
    ...(documentResult.data ?? []).map((item) => ({
      id: item.id, description: `Uploaded ${item.filename}`, created_at: item.created_at,
    })),
    ...completed.map((item) => {
      const exam = item.examinations as unknown as { title: string } | null;
      return { id: item.id, description: `Completed ${exam?.title ?? "a practice test"} · ${Number(item.percentage).toFixed(1)}%`, created_at: item.submitted_at ?? "" };
    }),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);

  return (
    <AppShell role="student" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <p className="text-sm text-slate-500">Student dashboard</p>
        <h1 className="mt-1 text-3xl font-bold">Welcome, {profile.full_name.split(" ")[0]}.</h1>
        <p className="mt-2 text-sm text-slate-500">{profile.school} · {profile.faculty} · {profile.department} · Level {profile.academic_level}</p>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[["Registered courses", courses.length], ["Available tests", examResult.count ?? 0], ["Tests completed", completed.length], ["Average score", `${average.toFixed(1)}%`], ["Personal best", best === null ? "—" : `${best.toFixed(1)}%`]].map(([label, value]) => (
            <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article>
          ))}
        </div>
        <div className="mt-8 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Your courses</h2><Link className="text-sm font-semibold text-indigo-700" href="/student/courses">See all</Link></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {courses.slice(0, 4).map((course) => <Link key={course.id} href={`/student/courses/${course.id}`} className="rounded-xl border border-slate-200 p-4 hover:border-indigo-300"><p className="text-xs font-bold uppercase text-indigo-600">{course.course_code}</p><p className="mt-1 font-semibold">{course.course_title}</p><span className="mt-3 inline-block text-sm text-indigo-700">Open workspace →</span></Link>)}
              {!courses.length && <p className="text-sm text-slate-500">No courses are registered yet.</p>}
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Recent activity</h2><Link href="/student/results" className="text-sm font-semibold text-indigo-700">Test history</Link></div>
            <div className="mt-3 space-y-3">{recent.map((item) => <div key={item.id} className="border-b border-slate-100 pb-3 last:border-0"><p className="text-sm">{item.description}</p><p className="mt-1 text-xs text-slate-500">{item.created_at ? new Date(item.created_at).toLocaleString() : ""}</p></div>)}{!recent.length && <p className="text-sm text-slate-500">Upload study materials or take a practice test to get started.</p>}</div>
          </section>
        </div>
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Your recent results</h2><Link href="/student/examinations" className="text-sm font-semibold text-indigo-700">Available tests</Link></div>
          <div className="mt-3 space-y-2">{completed.slice(0, 5).map((attempt) => {
            const exam = attempt.examinations as unknown as { title: string } | null;
            return <Link key={attempt.id} href={`/student/results/${attempt.id}`} className="flex items-center justify-between rounded-lg bg-slate-50 p-3"><span className="text-sm">{exam?.title ?? "Practice test"}</span><b>{Number(attempt.percentage).toFixed(1)}%</b></Link>;
          })}{!completed.length && <p className="text-sm text-slate-500">Your completed tests and scores will appear here.</p>}</div>
        </section>
      </div>
    </AppShell>
  );
}
