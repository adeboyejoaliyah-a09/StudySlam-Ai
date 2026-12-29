import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

export default async function AdminCoursesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/student");
  const { data: courses } = await supabase.from("courses").select("id,course_code,course_title,description").order("course_code");
  const { data: sessions } = await supabase.from("reading_sessions")
    .select("id,course_id,title,description,session_date").order("session_date", { ascending: false });

  async function createCourse(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const courseCode = String(formData.get("courseCode") ?? "").trim().toUpperCase();
    const courseTitle = String(formData.get("courseTitle") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    if (!courseCode || !courseTitle) throw new Error("Course code and title are required.");
    const { error } = await supabase.from("courses").insert({ course_code: courseCode, course_title: courseTitle, description });
    if (error) throw new Error(error.message);
    revalidatePath("/admin/courses");
  }

  async function updateCourse(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const id = String(formData.get("id"));
    const courseCode = String(formData.get("courseCode") ?? "").trim().toUpperCase();
    const courseTitle = String(formData.get("courseTitle") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    if (!id || !courseCode || !courseTitle) throw new Error("Course code and title are required.");
    const { error } = await supabase.from("courses")
      .update({ course_code: courseCode, course_title: courseTitle, description }).eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/admin/courses");
  }

  async function createReadingSession(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const courseId = String(formData.get("courseId") ?? "");
    const title = String(formData.get("title") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const sessionDate = String(formData.get("sessionDate") ?? "");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
    if (!courseId || !title) throw new Error("Choose a course and give the reading session a title.");
    const { error } = await supabase.from("reading_sessions").insert({
      course_id: courseId, title, description, session_date: sessionDate || null, created_by: user.id,
    });
    if (error) throw new Error(error.message);
    revalidatePath("/admin/courses");
    revalidatePath("/admin/documents");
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
        <form action={createReadingSession} className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-4">
          <select name="courseId" required className="rounded-lg border border-slate-300 px-3 py-2"><option value="">Course</option>{courses?.map((course) => <option value={course.id} key={course.id}>{course.course_code}</option>)}</select>
          <input name="title" placeholder="Reading session title" required className="rounded-lg border border-slate-300 px-3 py-2" />
          <input name="sessionDate" type="date" className="rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg border border-indigo-200 px-4 py-2 font-semibold text-indigo-700">Create reading session</button>
          <input name="description" placeholder="Description (optional)" className="rounded-lg border border-slate-300 px-3 py-2 md:col-span-4" />
        </form>
        <h2 className="mt-8 text-xl font-bold">Course catalog</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {courses?.map((course) => <article className="rounded-2xl border border-slate-200 bg-white p-5" key={course.id}><form action={updateCourse} className="space-y-3"><input type="hidden" name="id" value={course.id} /><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-500">Course code<input name="courseCode" defaultValue={course.course_code} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" /></label><label className="text-xs font-semibold text-slate-500">Course title<input name="courseTitle" defaultValue={course.course_title} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" /></label></div><label className="block text-xs font-semibold text-slate-500">Description<input name="description" defaultValue={course.description} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" /></label><button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Save course</button></form><div className="mt-4 border-t border-slate-100 pt-4"><p className="text-sm font-bold">Reading sessions</p>{sessions?.filter((session) => session.course_id === course.id).map((session) => <p className="mt-2 text-sm text-slate-600" key={session.id}>{session.title}{session.session_date ? ` · ${session.session_date}` : ""}</p>)}{!sessions?.some((session) => session.course_id === course.id) && <p className="mt-2 text-xs text-slate-500">No reading sessions yet.</p>}</div></article>)}
          {!courses?.length && <p className="text-sm text-slate-500">No courses have been created.</p>}
        </div>
      </div>
    </AppShell>
  );
}
