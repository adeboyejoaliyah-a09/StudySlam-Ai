import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function StudentDashboard() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (profile?.role === "admin") redirect("/admin");
  const { data: attempts } = await supabase.from("examination_attempts").select("score,percentage,status").eq("student_id", user.id);
  const submitted = attempts?.filter((attempt) => attempt.status === "submitted") ?? [];
  const average = submitted.length ? submitted.reduce((sum, attempt) => sum + Number(attempt.percentage), 0) / submitted.length : 0;

  return (
    <AppShell role="student" name={profile?.full_name ?? "Student"}>
      <div className="p-6 md:p-10">
        <p className="text-sm text-slate-500">Student dashboard</p>
        <h1 className="mt-1 text-3xl font-bold">Good to see you, {profile?.full_name?.split(" ")[0] ?? "student"}.</h1>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[["Examinations completed", submitted.length], ["Average score", `${average.toFixed(1)}%`], ["Courses", "View courses"]].map(([label,value]) => (
            <div className="rounded-2xl border border-slate-200 bg-white p-5" key={String(label)}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div>
          ))}
        </div>
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-bold">Continue practising</h2>
          <p className="mt-2 text-sm text-slate-500">Open published examinations from the Examinations page.</p>
        </section>
      </div>
    </AppShell>
  );
}
