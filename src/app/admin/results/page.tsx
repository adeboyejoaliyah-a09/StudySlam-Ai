import { AppShell } from "@/components/app-shell";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AdminResultsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: adminProfile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (adminProfile?.role !== "admin") redirect("/student");

  const admin = createAdminClient();
  const { data: attempts, error } = await admin.from("examination_attempts")
    .select("id,student_id,score,percentage,status,started_at,submitted_at,examinations(title,courses(course_code))")
    .order("started_at", { ascending: false }).limit(200);
  if (error) throw new Error(`Could not load exam participation: ${error.message}`);
  const studentIds = [...new Set((attempts ?? []).map((attempt) => attempt.student_id))];
  const { data: students, error: studentError } = studentIds.length
    ? await admin.from("profiles").select("id,full_name,email").in("id", studentIds)
    : { data: [], error: null };
  if (studentError) throw new Error(studentError.message);
  const studentMap = new Map((students ?? []).map((student) => [student.id, student]));

  return (
    <AppShell role="admin" name={adminProfile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Test participation & results</h1>
        <p className="mt-2 text-sm text-slate-500">Showing the latest {attempts?.length ?? 0} attempts.</p>
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {attempts?.map((attempt) => {
            const student = studentMap.get(attempt.student_id);
            const examination = attempt.examinations as unknown as { title: string; courses: { course_code: string } | null } | null;
            return <article key={attempt.id} className="grid gap-2 border-b border-slate-100 p-4 last:border-0 md:grid-cols-[1fr_1fr_1fr_auto] md:items-center"><div><b>{student?.full_name ?? "Student"}</b><p className="text-xs text-slate-500">{student?.email ?? ""}</p></div><div className="text-sm">{examination?.title ?? "Practice test"}<p className="text-xs text-slate-500">{examination?.courses?.course_code ?? ""}</p></div><p className="text-sm capitalize text-slate-600">{attempt.status} · {attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleString() : "In progress"}</p><b>{attempt.status === "submitted" ? `${Number(attempt.percentage).toFixed(1)}% (${attempt.score})` : "—"}</b></article>;
          })}
          {!attempts?.length && <p className="p-5 text-sm text-slate-500">No student attempts yet.</p>}
        </div>
      </div>
    </AppShell>
  );
}
