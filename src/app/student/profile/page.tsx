"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";

export default async function StudentProfilePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile, error } = await supabase.from("profiles")
    .select("full_name,email,role,school,faculty,department,academic_level,onboarding_completed")
    .eq("id", user.id).single();
  if (error || !profile) throw new Error(`Could not load profile: ${error?.message ?? "No profile found"}`);
  if (profile.role === "admin") redirect("/admin");
  if (!profile.onboarding_completed) redirect("/onboarding");

  async function updateProfile(formData: FormData) {
    "use server";
    const client = await createClient();
    const { data: { user: currentUser } } = await client.auth.getUser();
    if (!currentUser) redirect("/login");
    const updates = {
      full_name: String(formData.get("fullName") ?? "").trim(),
      school: String(formData.get("school") ?? "").trim(),
      faculty: String(formData.get("faculty") ?? "").trim(),
      department: String(formData.get("department") ?? "").trim(),
      academic_level: String(formData.get("academicLevel") ?? "").trim(),
    };
    if (Object.values(updates).some((value) => value.length < 2)) throw new Error("Complete all profile fields.");
    const { error: saveError } = await client.from("profiles").update(updates).eq("id", currentUser.id);
    if (saveError) throw new Error(`Profile update failed: ${saveError.message}`);
    revalidatePath("/student");
    revalidatePath("/student/profile");
  }

  return (
    <AppShell role="student" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Academic profile</h1>
        <form action={updateProfile} className="mt-6 grid max-w-2xl gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
          <label className="text-sm font-semibold">Full name<input name="fullName" defaultValue={profile.full_name} required minLength={2} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" /></label>
          <label className="text-sm font-semibold">Email<input value={profile.email} disabled className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-slate-500" /></label>
          <label className="text-sm font-semibold">School / Institution<input name="school" defaultValue={profile.school ?? ""} required className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" /></label>
          <label className="text-sm font-semibold">Faculty<input name="faculty" defaultValue={profile.faculty ?? ""} required className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" /></label>
          <label className="text-sm font-semibold">Department<input name="department" defaultValue={profile.department ?? ""} required className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" /></label>
          <label className="text-sm font-semibold">Academic level<input name="academicLevel" defaultValue={profile.academic_level ?? ""} required className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" /></label>
          <button className="sm:col-span-2 rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white">Save profile</button>
        </form>
      </div>
    </AppShell>
  );
}
