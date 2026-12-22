"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Exam = { id: string; title: string; description: string; duration_minutes: number };

export default function StudentExaminationsPage() {
  const router = useRouter();
  const [exams, setExams] = useState<Exam[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    createClient().from("examinations").select("id,title,description,duration_minutes").eq("status", "published").then(({ data }) => setExams(data ?? []));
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
        {!exams.length && <p className="text-sm text-slate-500">No published examinations are available.</p>}
      </div>
    </main>
  );
}
