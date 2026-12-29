import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export default async function AttemptResultPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role,onboarding_completed").eq("id", user.id).single();
  if (profile?.role === "admin") redirect("/admin");
  if (!profile?.onboarding_completed) redirect("/onboarding");
  const { data: attempt, error } = await supabase.from("examination_attempts")
    .select("id,score,percentage,status,started_at,submitted_at,examinations(title,total_marks)")
    .eq("id", attemptId).eq("student_id", user.id).single();
  if (error || !attempt || attempt.status !== "submitted") notFound();

  const { data: answers, error: answersError } = await createAdminClient().from("student_answers")
    .select("id,answer,marks_awarded,is_correct,feedback,needs_review,questions(question_text,correct_answer,explanation,question_type)")
    .eq("attempt_id", attempt.id);
  if (answersError) throw new Error(`Could not load answer review: ${answersError.message}`);
  const exam = attempt.examinations as unknown as { title: string; total_marks: number } | null;
  const correctCount = answers?.filter((answer) => answer.is_correct === true).length ?? 0;
  const missedCount = answers?.filter((answer) => answer.is_correct === false).length ?? 0;
  const unansweredCount = answers?.filter((answer) => !answer.answer.trim()).length ?? 0;
  const timeSpent = attempt.submitted_at
    ? Math.max(0, Math.round((new Date(attempt.submitted_at).getTime() - new Date(attempt.started_at).getTime()) / 60_000))
    : 0;

  return (
    <AppShell role="student" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <Link href="/student/results" className="text-sm font-semibold text-indigo-700">← All results</Link>
        <h1 className="mt-4 text-3xl font-bold">{exam?.title ?? "Practice test"} results</h1>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[["Score", `${Number(attempt.score).toFixed(1)} / ${exam?.total_marks ?? 0}`], ["Percentage", `${Number(attempt.percentage).toFixed(1)}%`], ["Correct / incorrect", `${correctCount} / ${missedCount}`], ["Unanswered / minutes", `${unansweredCount} / ${timeSpent}`]].map(([label, value]) => <article className="rounded-xl border border-slate-200 bg-white p-4" key={label}><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></article>)}
        </div>
        <section className="mt-7 space-y-4">
          <h2 className="text-xl font-bold">Answer review</h2>
          {answers?.map((row, index) => {
            const question = row.questions as unknown as { question_text: string; correct_answer: string; explanation: string; question_type: string } | null;
            return <article className="rounded-xl border border-slate-200 bg-white p-5" key={row.id}><p className="text-xs font-bold uppercase text-slate-500">Question {index + 1} · {row.marks_awarded} marks</p><h3 className="mt-2 font-semibold">{question?.question_text ?? "Question"}</h3><p className="mt-3 text-sm"><b>Your answer:</b> {row.answer || "Not answered"}</p>{question?.question_type !== "theory" && <p className="mt-2 text-sm"><b>Correct answer:</b> {question?.correct_answer}</p>}<p className="mt-2 text-sm text-slate-600">{row.feedback ?? question?.explanation}</p>{row.needs_review && <p className="mt-2 text-xs font-semibold text-amber-700">Instructor review required</p>}</article>;
          })}
        </section>
      </div>
    </AppShell>
  );
}
