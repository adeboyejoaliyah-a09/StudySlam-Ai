"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function GenerateQuestionsPage() {
  const [courses, setCourses] = useState<Array<{ id: string; course_code: string }>>([]);
  const [documents, setDocuments] = useState<Array<{ id: string; filename: string }>>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.from("courses").select("id,course_code").then(({ data }) => setCourses(data ?? []));
  }, []);

  async function loadDocuments(courseId: string) {
    const { data } = await createClient().from("documents").select("id,filename").eq("course_id", courseId).eq("processing_status", "completed");
    setDocuments(data ?? []);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/questions/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseId: form.get("courseId"),
        documentId: form.get("documentId"),
        count: Number(form.get("count")),
        types: form.getAll("types"),
        difficulties: form.getAll("difficulties"),
      }),
    });
    const payload = await response.json();
    setMessage(response.ok ? `Created ${payload.created} questions for review.` : payload.error ?? "Generation failed");
    setLoading(false);
  }

  return (
    <main className="p-6 md:ml-64 md:p-10">
      <h1 className="text-3xl font-bold">Generate questions</h1>
      <form onSubmit={submit} className="mt-6 max-w-3xl rounded-2xl border border-slate-200 bg-white p-5">
        <div className="grid gap-3 md:grid-cols-3">
          <select name="courseId" required onChange={(event) => loadDocuments(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2"><option value="">Course</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.course_code}</option>)}</select>
          <select name="documentId" required className="rounded-lg border border-slate-300 px-3 py-2"><option value="">Processed document</option>{documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}</select>
          <input name="count" type="number" min="1" max="50" defaultValue="10" required className="rounded-lg border border-slate-300 px-3 py-2" />
        </div>
        <fieldset className="mt-5"><legend className="text-sm font-bold">Question types</legend><div className="mt-2 grid gap-2 sm:grid-cols-3">{["multiple_choice","true_false","fill_in_gap","short_answer","theory","calculation"].map((type) => <label className="flex gap-2 text-sm" key={type}><input type="checkbox" name="types" value={type} defaultChecked={type === "multiple_choice"} />{type.replace("_"," ")}</label>)}</div></fieldset>
        <fieldset className="mt-5"><legend className="text-sm font-bold">Difficulty</legend><div className="mt-2 flex gap-5">{["easy","medium","hard"].map((difficulty) => <label className="flex gap-2 text-sm" key={difficulty}><input type="checkbox" name="difficulties" value={difficulty} defaultChecked={difficulty === "medium"} />{difficulty}</label>)}</div></fieldset>
        <button disabled={loading} className="mt-6 rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-60">{loading ? "Generating..." : "Generate questions"}</button>
      </form>
      {message && <p className="mt-4 max-w-3xl rounded-lg bg-slate-100 p-3 text-sm">{message}</p>}
    </main>
  );
}
