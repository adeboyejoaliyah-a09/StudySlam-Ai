import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AdminExaminationsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const adminId = user.id;
  const { data: profile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/student");
  const [{ data: courses }, { data: approved }] = await Promise.all([
    supabase.from("courses").select("id,course_code,course_title"),
    supabase.from("questions").select("id,question_text,marks").eq("approval_status", "approved"),
  ]);

  async function createExamination(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const courseId = String(formData.get("courseId"));
    const title = String(formData.get("title")).trim();
    const duration = Number(formData.get("duration"));
    const selected = formData.getAll("questionIds").map(String);
    if (!courseId || !title || duration < 1 || !selected.length) throw new Error("Complete the examination fields and select at least one approved question.");
    const { data: exam, error } = await supabase.from("examinations").insert({
      course_id: courseId, title, duration_minutes: duration, status: "draft", created_by: adminId,
    }).select("id").single();
    if (error) throw new Error(error.message);
    const { data: approvedQuestions } = await supabase.from("questions").select("id,marks").in("id", selected).eq("approval_status", "approved");
    const rows = approvedQuestions?.map((question, index) => ({ examination_id: exam.id, question_id: question.id, question_order: index + 1, marks: question.marks })) ?? [];
    const totalMarks = rows.reduce((sum, row) => sum + row.marks, 0);
    const { error: linkError } = await supabase.from("examination_questions").insert(rows);
    if (linkError) throw new Error(linkError.message);
    await supabase.from("examinations").update({ total_marks: totalMarks }).eq("id", exam.id);
  }

  async function publish(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const id = String(formData.get("id"));
    await supabase.from("examinations").update({ status: "published" }).eq("id", id);
  }

  const { data: examinations } = await supabase.from("examinations").select("id,title,status,duration_minutes,total_marks").order("created_at", { ascending: false });

  return (
    <AppShell role="admin" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Examinations</h1>
        <form action={createExamination} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="grid gap-3 md:grid-cols-3"><select name="courseId" required className="rounded-lg border border-slate-300 px-3 py-2"><option value="">Course</option>{courses?.map((course) => <option value={course.id} key={course.id}>{course.course_code} - {course.course_title}</option>)}</select><input name="title" required placeholder="Examination title" className="rounded-lg border border-slate-300 px-3 py-2" /><input name="duration" type="number" min="1" required placeholder="Duration (minutes)" className="rounded-lg border border-slate-300 px-3 py-2" /></div>
          <p className="mt-5 text-sm font-bold">Approved questions</p>
          <div className="mt-2 max-h-56 space-y-2 overflow-auto">{approved?.map((question) => <label className="flex gap-3 rounded-lg border border-slate-200 p-3 text-sm" key={question.id}><input type="checkbox" name="questionIds" value={question.id} /><span>{question.question_text}</span></label>)}</div>
          {!approved?.length && <p className="mt-2 text-sm text-slate-500">No approved questions are available.</p>}
          <button className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Create examination</button>
        </form>
        <div className="mt-6 space-y-3">{examinations?.map((exam) => <article className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4" key={exam.id}><div><b>{exam.title}</b><p className="text-sm text-slate-500">{exam.duration_minutes} minutes · {exam.total_marks} marks · {exam.status}</p></div>{exam.status === "draft" && <form action={publish}><input type="hidden" name="id" value={exam.id} /><button className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white">Publish</button></form>}</article>)}</div>
      </div>
    </AppShell>
  );
}
