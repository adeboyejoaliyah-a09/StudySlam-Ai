import { AppShell } from "@/components/app-shell";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AdminAnalyticsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/student");

  const admin = createAdminClient();
  const [{ data: attempts, error: attemptsError }, { data: courses, error: coursesError }, { count: studentCount, error: studentsError }] = await Promise.all([
    admin.from("examination_attempts").select("percentage,status,examinations(course_id)").eq("status", "submitted"),
    admin.from("courses").select("id,course_code,course_title").order("course_code"),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student"),
  ]);
  if (attemptsError || coursesError || studentsError) throw new Error(attemptsError?.message ?? coursesError?.message ?? studentsError?.message ?? "Could not load analytics.");
  const submitted = attempts ?? [];
  const average = submitted.length
    ? submitted.reduce((sum, item) => sum + Number(item.percentage), 0) / submitted.length
    : 0;
  const courseStats = new Map<string, { total: number; count: number }>();
  for (const attempt of submitted) {
    const exam = attempt.examinations as unknown as { course_id: string } | null;
    if (!exam?.course_id) continue;
    const stat = courseStats.get(exam.course_id) ?? { total: 0, count: 0 };
    stat.total += Number(attempt.percentage);
    stat.count += 1;
    courseStats.set(exam.course_id, stat);
  }

  return (
    <AppShell role="admin" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Academic analytics</h1>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[["Students", studentCount ?? 0], ["Submitted attempts", submitted.length], ["Class average", `${average.toFixed(1)}%`]].map(([label, value]) => <article className="rounded-xl border border-slate-200 bg-white p-5" key={String(label)}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article>)}
        </div>
        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-bold">Course performance</h2>
          <div className="mt-4 space-y-4">{(courses ?? []).map((course) => {
            const stat = courseStats.get(course.id);
            const score = stat ? stat.total / stat.count : 0;
            return <div key={course.id}><div className="flex justify-between gap-4 text-sm"><span>{course.course_code} · {course.course_title}</span><b>{stat ? `${score.toFixed(1)}% average · ${stat.count} attempts` : "No submissions"}</b></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-500" style={{ width: `${score}%` }} /></div></div>;
          })}{!courses?.length && <p className="text-sm text-slate-500">No courses have been created.</p>}</div>
        </section>
      </div>
    </AppShell>
  );
}
