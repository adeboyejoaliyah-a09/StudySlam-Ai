import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";

export default async function StudentCoursesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles")
    .select("full_name,role,onboarding_completed").eq("id", user.id).single();
  if (profile?.role === "admin") redirect("/admin");
  if (!profile?.onboarding_completed) redirect("/onboarding");

  const { data: enrollments, error } = await supabase.from("student_courses")
    .select("course_id").eq("student_id", user.id);
  if (error) throw new Error(`Could not load your courses: ${error.message}`);
  const courseIds = enrollments?.map((row) => row.course_id) ?? [];
  const { data: courses, error: coursesError } = courseIds.length
    ? await supabase.from("courses").select("id,course_code,course_title,description").in("id", courseIds).order("course_code")
    : { data: [], error: null };
  if (coursesError) throw new Error(`Could not load course details: ${coursesError.message}`);

  return (
    <AppShell role="student" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">My courses</h1>
        <p className="mt-2 text-slate-500">Each course has its own materials, AI tutor and practice tests.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {courses?.map((course) => <Link href={`/student/courses/${course.id}`} key={course.id} className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-lg"><p className="text-xs font-bold uppercase text-indigo-600">{course.course_code}</p><h2 className="mt-1 text-lg font-bold">{course.course_title}</h2><p className="mt-2 text-sm text-slate-500">{course.description || "Open your course workspace to upload materials and practise."}</p><span className="mt-4 inline-block text-sm font-semibold text-indigo-700">Open workspace →</span></Link>)}
          {!courses?.length && <div className="rounded-xl bg-white p-5 text-sm text-slate-500">No courses are registered yet. Complete onboarding to add your courses.</div>}
        </div>
      </div>
    </AppShell>
  );
}
