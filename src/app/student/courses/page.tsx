import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function StudentCoursesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: courses } = await supabase.from("courses").select("id,course_code,course_title,description").order("course_code");
  return <main className="p-6 md:ml-64 md:p-10"><h1 className="text-3xl font-bold">Courses</h1><div className="mt-6 grid gap-4 md:grid-cols-2">{courses?.map((course) => <article className="rounded-2xl border border-slate-200 bg-white p-5" key={course.id}><p className="text-xs font-bold uppercase text-indigo-600">{course.course_code}</p><h2 className="mt-1 font-bold">{course.course_title}</h2><p className="mt-2 text-sm text-slate-500">{course.description || "No description"}</p></article>)}</div></main>;
}
