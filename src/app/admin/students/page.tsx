import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AdminStudentsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: adminProfile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (adminProfile?.role !== "admin") redirect("/student");

  const { data: students, error } = await supabase.from("profiles")
    .select("id,full_name,email,school,faculty,department,academic_level,onboarding_completed,created_at")
    .eq("role", "student").order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load students: ${error.message}`);
  const studentIds = students?.map((student) => student.id) ?? [];
  const { data: registrations, error: registrationError } = studentIds.length
    ? await supabase.from("student_courses").select("student_id").in("student_id", studentIds)
    : { data: [], error: null };
  if (registrationError) throw new Error(registrationError.message);
  const courseCounts = new Map<string, number>();
  for (const row of registrations ?? []) courseCounts.set(row.student_id, (courseCounts.get(row.student_id) ?? 0) + 1);

  return (
    <AppShell role="admin" name={adminProfile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Student management</h1>
        <p className="mt-2 text-sm text-slate-500">{students?.length ?? 0} registered student accounts</p>
        <div className="mt-6 space-y-3">
          {students?.map((student) => <article key={student.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-[1.4fr_1.2fr_1fr_auto] md:items-center"><div><b>{student.full_name}</b><p className="text-sm text-slate-500">{student.email}</p></div><div className="text-sm">{student.department || "Department not set"}<p className="text-xs text-slate-500">{student.school || "Institution not set"}</p></div><div className="text-sm">{courseCounts.get(student.id) ?? 0} course(s)<p className="text-xs text-slate-500">Level {student.academic_level || "—"}</p></div><span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${student.onboarding_completed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{student.onboarding_completed ? "Onboarded" : "Onboarding pending"}</span></article>)}
          {!students?.length && <p className="rounded-xl bg-white p-5 text-sm text-slate-500">No students registered yet.</p>}
        </div>
      </div>
    </AppShell>
  );
}
