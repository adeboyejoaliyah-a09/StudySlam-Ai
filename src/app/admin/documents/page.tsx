"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type DocumentRow = { id: string; filename: string; processing_status: string; processing_error: string | null };
type CourseRow = { id: string; course_code: string };

export default function AdminDocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from("documents").select("id,filename,processing_status,processing_error").order("created_at", { ascending: false }),
      supabase.from("courses").select("id,course_code").order("course_code"),
    ]).then(([documentResult, courseResult]) => {
      setDocuments(documentResult.data ?? []);
      setCourses(courseResult.data ?? []);
    });
  }, []);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    const form = event.currentTarget;
    const result = await fetch("/api/documents/upload", { method: "POST", body: new FormData(form) });
    const payload = await result.json();
    if (!result.ok) setError(payload.error ?? "Upload failed");
    else {
      setDocuments((current) => [{ id: payload.id, filename: payload.filename, processing_status: "uploaded", processing_error: null }, ...current]);
      form.reset();
    }
    setLoading(false);
  }

  async function processDocument(documentId: string) {
    setLoading(true);
    setError("");
    const response = await fetch("/api/documents/process", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documentId }) });
    const payload = await response.json();
    if (!response.ok) setError(payload.error ?? "Processing failed");
    setDocuments((current) => current.map((document) => document.id === documentId ? { ...document, processing_status: response.ok ? "completed" : "failed", processing_error: payload.error ?? null } : document));
    setLoading(false);
  }

  return (
    <main className="p-6 md:ml-64 md:p-10">
      <h1 className="text-3xl font-bold">Documents</h1>
      <form onSubmit={upload} className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-4">
        <select name="courseId" required className="rounded-lg border border-slate-300 px-3 py-2"><option value="">Select course</option>{courses.map((course) => <option value={course.id} key={course.id}>{course.course_code}</option>)}</select>
        <select name="documentType" className="rounded-lg border border-slate-300 px-3 py-2"><option value="lecture_notes">Lecture notes</option><option value="past_questions">Past questions</option><option value="supplementary">Supplementary</option></select>
        <input name="file" type="file" accept="application/pdf" required className="text-sm" />
        <button disabled={loading} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-60">Upload PDF</button>
      </form>
      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="mt-6 space-y-3">
        {documents.map((document) => <article className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4" key={document.id}><div><b>{document.filename}</b><p className="mt-1 text-sm capitalize text-slate-500">{document.processing_status.replace("_", " ")}</p>{document.processing_error && <p className="mt-1 text-xs text-red-600">{document.processing_error}</p>}</div><button disabled={loading || document.processing_status === "completed"} onClick={() => processDocument(document.id)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">{document.processing_status === "completed" ? "Processed" : "Process"}</button></article>)}
        {!documents.length && <p className="text-sm text-slate-500">No documents uploaded.</p>}
      </div>
    </main>
  );
}
