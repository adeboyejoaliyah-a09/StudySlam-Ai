import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";

export default async function StudentResultsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role,onboarding_completed").eq("id", user.id).single();
  if (profile?.role === "admin") redirect("/admin");
  if (!profile?.onboarding_completed) redirect("/onboarding");
  const { data: attempts, error } = await supabase.from("examination_attempts")
    .select("id,score,percentage,status,started_at,submitted_at,examinations(id,title,course_id)")
    .eq("student_id", user.id).order("started_at", { ascending: false });
  if (error) throw new Error(`Could not load test history: ${error.message}`);
  const completed = attempts?.filter((attempt) => attempt.status === "submitted") ?? [];
  const average = completed.length
    ? completed.reduce((total, attempt) => total + Number(attempt.percentage), 0) / completed.length
    : 0;
  const courseScores = new Map<string, { total: number; count: number }>();
  for (const attempt of completed) {
    const exam = attempt.examinations as unknown as { course_id: string } | null;
    if (!exam?.course_id) continue;
    const value = courseScores.get(exam.course_id) ?? { total: 0, count: 0 };
    value.total += Number(attempt.percentage);
    value.count += 1;
    courseScores.set(exam.course_id, value);
  }
  const courseIds = [...courseScores.keys()];
  const courseResult = courseIds.length
    ? await supabase.from("courses").select("id,course_code,course_title").in("id", courseIds)
    : null;
  if (courseResult?.error) throw new Error(`Could not load course scores: ${courseResult.error.message}`);
  const courses = courseResult?.data ?? [];
  const courseNames = new Map((courses ?? []).map((course) => [course.id, `${course.course_code} · ${course.course_title}`]));
  const completedIds = completed.map((attempt) => attempt.id);
  const { data: answerRows, error: answerError } = completedIds.length
    ? await supabase.from("student_answers").select("marks_awarded,questions(topic_id,marks)").in("attempt_id", completedIds)
    : { data: [], error: null };
  if (answerError) throw new Error(`Could not calculate topic progress: ${answerError.message}`);
  const topicTotals = new Map<string, { awarded: number; available: number }>();
  for (const answer of answerRows ?? []) {
    const question = answer.questions as unknown as { topic_id: string | null; marks: number } | null;
    if (!question?.topic_id) continue;
    const total = topicTotals.get(question.topic_id) ?? { awarded: 0, available: 0 };
    total.awarded += Number(answer.marks_awarded);
    total.available += Number(question.marks);
    topicTotals.set(question.topic_id, total);
  }
  const topicIds = [...topicTotals.keys()];
  const { data: topics, error: topicsError } = topicIds.length
    ? await supabase.from("course_topics").select("id,topic_name").in("id", topicIds)
    : { data: [], error: null };
  if (topicsError) throw new Error(`Could not load topic names: ${topicsError.message}`);
  const topicNames = new Map((topics ?? []).map((topic) => [topic.id, topic.topic_name]));
  const trends = completed.slice(0, 8).reverse();

  return (
    <AppShell role="student" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Test history & performance</h1>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[["Tests completed", completed.length], ["Average score", `${average.toFixed(1)}%`], ["Best score", completed.length ? `${Math.max(...completed.map((item) => Number(item.percentage))).toFixed(1)}%` : "—"]].map(([label, value]) => <article className="rounded-xl border border-slate-200 bg-white p-5" key={label}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article>)}
        </div>
        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-bold">Course performance</h2>
          <div className="mt-3 space-y-3">{courseScores.size ? [...courseScores].map(([courseId, data]) => <div key={courseId} className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0"><span className="text-sm">{courseNames.get(courseId) ?? "Course"}</span><b>{(data.total / data.count).toFixed(1)}% average · {data.count} tests</b></div>) : <p className="text-sm text-slate-500">Complete a practice test to see course-by-course performance.</p>}</div>
        </section>
        <section className="mt-7 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-bold">Topic strengths & revision areas</h2>
            <div className="mt-4 space-y-4">{[...topicTotals].map(([topicId, total]) => {
              const score = total.available ? (total.awarded / total.available) * 100 : 0;
              return <div key={topicId}><div className="flex justify-between gap-3 text-sm"><span>{topicNames.get(topicId) ?? "Course topic"}</span><b>{score.toFixed(0)}%</b></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${score < 60 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${score}%` }} /></div></div>;
            })}{!topicTotals.size && <p className="text-sm text-slate-500">Topic-level progress appears when test questions are tagged with topics.</p>}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-bold">Score progress</h2>
            <div className="mt-4 space-y-3">{trends.map((attempt) => {
              const exam = attempt.examinations as unknown as { title: string } | null;
              const score = Number(attempt.percentage);
              return <div key={attempt.id}><div className="flex justify-between gap-3 text-xs"><span className="truncate">{exam?.title ?? "Practice test"}</span><b>{score.toFixed(1)}%</b></div><div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-500" style={{ width: `${Math.min(100, Math.max(0, score))}%` }} /></div></div>;
            })}{!trends.length && <p className="text-sm text-slate-500">Complete a practice test to track progress.</p>}</div>
          </div>
        </section>
        <section className="mt-7">
          <h2 className="text-xl font-bold">All attempts</h2>
          <div className="mt-3 space-y-3">{attempts?.map((attempt) => {
            const exam = attempt.examinations as unknown as { title: string } | null;
            const content = <><div><b>{exam?.title ?? "Practice test"}</b><p className="mt-1 text-sm capitalize text-slate-500">{attempt.status} · {attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleString() : "In progress"}</p></div><strong>{attempt.status === "submitted" ? `${Number(attempt.percentage).toFixed(1)}%` : "Continue"}</strong></>;
            const examId = (attempt.examinations as unknown as { id: string } | null)?.id;
            return attempt.status === "submitted"
              ? <Link href={`/student/results/${attempt.id}`} key={attempt.id} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">{content}</Link>
              : <Link href={`/student/examinations/${examId}`} key={attempt.id} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">{content}</Link>;
          })}{!attempts?.length && <p className="rounded-xl bg-white p-5 text-sm text-slate-500">No test attempts yet.</p>}</div>
        </section>
      </div>
    </AppShell>
  );
}
