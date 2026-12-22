import { createClient } from "@/lib/supabase/server";
import { rankAttempts } from "@/lib/ranking";
import { redirect } from "next/navigation";

export default async function LeaderboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: attempts } = await supabase
    .from("examination_attempts")
    .select("student_id,score,percentage")
    .eq("status", "submitted");
  const ranking = rankAttempts(attempts?.map((attempt) => ({
    student_id: attempt.student_id,
    score: Number(attempt.score),
    percentage: Number(attempt.percentage),
  })) ?? []);
  const ids = ranking.map((entry) => entry.studentId);
  const { data: profiles } = await supabase.from("profiles").select("id,full_name").in("id", ids);
  const names = new Map(profiles?.map((profile) => [profile.id, profile.full_name]) ?? []);

  return (
    <main className="p-6 md:ml-64 md:p-10">
      <h1 className="text-3xl font-bold">Class leaderboard</h1>
      <p className="mt-2 text-sm text-slate-500">Ranked by points, then average score.</p>
      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {ranking.map((entry) => <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 last:border-0" key={entry.studentId}><div><b>{names.get(entry.studentId) ?? "Student"}</b><p className="text-sm text-slate-500">{entry.attempts} examination(s)</p></div><div className="text-right"><b>#{entry.rank}</b><p className="text-sm text-slate-500">{entry.averageScore.toFixed(1)}% average</p></div></div>)}
        {!ranking.length && <p className="p-5 text-sm text-slate-500">No completed examinations yet.</p>}
      </div>
    </main>
  );
}
