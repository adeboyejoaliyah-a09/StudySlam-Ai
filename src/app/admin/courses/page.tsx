import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AdminCoursesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/student");
  const { data: courses } = await supabase.from("courses").select("id,course_code,course_title,description").order("course_code");

  async function createCourse(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const courseCode = String(formData.get("courseCode") ?? "").trim().toUpperCase();
    const courseTitle = String(formData.get("courseTitle") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    if (!courseCode || !courseTitle) throw new Error("Course code and title are required.");
    const { error } = await supabase.from("courses").insert({ course_code: courseCode, course_title: courseTitle, description });
    if (error) throw new Error(error.message);
  }

  return (
    <AppShell role="admin" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Courses</h1>
        <form action={createCourse} className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-4">
          <input name="courseCode" placeholder="Course code" className="rounded-lg border border-slate-300 px-3 py-2" required />
          <input name="courseTitle" placeholder="Course title" className="rounded-lg border border-slate-300 px-3 py-2" required />
          <input name="description" placeholder="Description" className="rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Create course</button>
        </form>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {courses?.map((course) => <article className="rounded-2xl border border-slate-200 bg-white p-5" key={course.id}><p className="text-xs font-bold uppercase text-indigo-600">{course.course_code}</p><h2 className="mt-1 font-bold">{course.course_title}</h2><p className="mt-2 text-sm text-slate-500">{course.description || "No description"}</p></article>)}
          {!courses?.length && <p className="text-sm text-slate-500">No courses have been created.</p>}
        </div>
      </div>
    </AppShell>
  );
}
