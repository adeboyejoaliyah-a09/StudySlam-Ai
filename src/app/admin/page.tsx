import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AdminDashboard() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/student");
  const [students, courses, documents, questions, attempts] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student"),
    supabase.from("courses").select("id", { count: "exact", head: true }),
    supabase.from("documents").select("id", { count: "exact", head: true }),
    supabase.from("questions").select("id", { count: "exact", head: true }),
    supabase.from("examination_attempts").select("id", { count: "exact", head: true }),
  ]);

  return (
    <AppShell role="admin" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <p className="text-sm text-slate-500">Administrator dashboard</p>
        <h1 className="mt-1 text-3xl font-bold">Academic operations</h1>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[["Students", students.count ?? 0], ["Courses", courses.count ?? 0], ["Documents", documents.count ?? 0], ["Questions", questions.count ?? 0], ["Test attempts", attempts.count ?? 0]].map(([label,value]) => (
            <div className="rounded-2xl border border-slate-200 bg-white p-5" key={String(label)}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
