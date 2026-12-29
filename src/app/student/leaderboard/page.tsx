import { AppShell } from "@/components/app-shell";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { rankAttempts } from "@/lib/ranking";
import { redirect } from "next/navigation";

export default async function LeaderboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role,onboarding_completed").eq("id", user.id).single();
  if (profile?.role === "admin") redirect("/admin");
  if (!profile?.onboarding_completed) redirect("/onboarding");

  const admin = createAdminClient();
  const { data: attempts, error } = await admin.from("examination_attempts")
    .select("student_id,score,percentage").eq("status", "submitted");
  if (error) throw new Error(`Could not calculate leaderboard: ${error.message}`);
  const ranking = rankAttempts((attempts ?? []).map((attempt) => ({
    student_id: attempt.student_id,
    score: Number(attempt.score),
    percentage: Number(attempt.percentage),
  })));
  const ids = ranking.map((entry) => entry.studentId);
  const { data: students, error: studentsError } = ids.length
    ? await admin.from("profiles").select("id,full_name").in("id", ids)
    : { data: [], error: null };
  if (studentsError) throw new Error(`Could not load leaderboard names: ${studentsError.message}`);
  const names = new Map((students ?? []).map((student) => [student.id, student.full_name]));

  return (
    <AppShell role="student" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Class leaderboard</h1>
        <p className="mt-2 text-sm text-slate-500">Points = 10 × total marks + percentage per submitted test; ties are broken by average percentage.</p>
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {ranking.map((entry) => <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 last:border-0" key={entry.studentId}><div><b>{names.get(entry.studentId) ?? "Student"}</b><p className="text-sm text-slate-500">{entry.attempts} completed test(s)</p></div><div className="text-right"><b>#{entry.rank}</b><p className="text-sm text-slate-500">{entry.averageScore.toFixed(1)}% average</p></div></div>)}
          {!ranking.length && <p className="p-5 text-sm text-slate-500">No completed examinations yet.</p>}
        </div>
      </div>
    </AppShell>
  );
}
