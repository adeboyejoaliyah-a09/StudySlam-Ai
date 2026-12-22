import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function StudentResultsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: attempts } = await supabase
    .from("examination_attempts")
    .select("id,score,percentage,status,submitted_at,examinations(title)")
    .eq("student_id", user.id)
    .order("submitted_at", { ascending: false });
  return (
    <main className="p-6 md:ml-64 md:p-10">
      <h1 className="text-3xl font-bold">Results</h1>
      <div className="mt-6 space-y-3">
        {attempts?.map((attempt) => {
          const exam = attempt.examinations as unknown as { title: string } | null;
          return <article className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5" key={attempt.id}><div><b>{exam?.title ?? "Examination"}</b><p className="mt-1 text-sm text-slate-500">{attempt.status}</p></div><strong className="text-xl">{Number(attempt.percentage).toFixed(1)}%</strong></article>;
        })}
        {!attempts?.length && <p className="text-sm text-slate-500">No submitted examination results yet.</p>}
      </div>
    </main>
  );
}
