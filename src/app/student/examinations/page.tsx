"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

type Exam = { id: string; title: string; description: string; duration_minutes: number };

export default function StudentExaminationsPage() {
  const router = useRouter();
  const [exams, setExams] = useState<Exam[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    void (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setMessage("Sign in to view examinations."); setLoading(false); return; }
      const { data: enrollments, error: enrollmentError } = await supabase
        .from("student_courses").select("course_id").eq("student_id", user.id);
      if (enrollmentError) { setMessage(enrollmentError.message); setLoading(false); return; }
      const courseIds = enrollments?.map((row) => row.course_id) ?? [];
      if (!courseIds.length) { setExams([]); setLoading(false); return; }
      const { data, error } = await supabase.from("examinations")
        .select("id,title,description,duration_minutes").eq("status", "published")
        .in("course_id", courseIds).order("created_at", { ascending: false });
      if (error) setMessage(error.message);
      else setExams(data ?? []);
      setLoading(false);
    })();
  }, []);

  async function start(examinationId: string) {
    setMessage("");
    const response = await fetch("/api/examinations/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examinationId }) });
    const payload = await response.json();
    if (!response.ok) setMessage(payload.error ?? "Unable to start examination");
    else router.push(`/student/examinations/${examinationId}`);
  }

  return (
    <main className="p-6 md:ml-64 md:p-10">
      <h1 className="text-3xl font-bold">Available examinations</h1>
      {message && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {exams.map((exam) => <article className="rounded-2xl border border-slate-200 bg-white p-5" key={exam.id}><h2 className="font-bold">{exam.title}</h2><p className="mt-2 text-sm text-slate-500">{exam.description || "No instructions supplied"}</p><div className="mt-4 flex items-center justify-between"><span className="text-sm text-slate-500">{exam.duration_minutes} minutes</span><button onClick={() => start(exam.id)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Start</button></div></article>)}
        {!loading && !exams.length && <p className="text-sm text-slate-500">No published examinations are available for your registered courses. Open a course workspace to generate a personal practice test.</p>}
        {loading && <p className="text-sm text-slate-500">Loading examinations...</p>}
      </div>
      <p className="mt-4 text-sm"><Link className="text-indigo-700" href="/student/courses">Go to course workspaces →</Link></p>
    </main>
  );
}
