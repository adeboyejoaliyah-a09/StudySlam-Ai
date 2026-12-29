"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type DocumentRow = { id: string; filename: string; processing_status: string; processing_error: string | null; course_id: string };
type CourseRow = { id: string; course_code: string };
type ReadingSession = { id: string; title: string; course_id: string };

export function AdminDocuments() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    void Promise.all([
      supabase.from("documents").select("id,filename,processing_status,processing_error,course_id").order("created_at", { ascending: false }),
      supabase.from("courses").select("id,course_code").order("course_code"),
      supabase.from("reading_sessions").select("id,title,course_id").order("session_date", { ascending: false }),
    ]).then(([documentResult, courseResult, sessionResult]) => {
      if (documentResult.error) setError(documentResult.error.message);
      else setDocuments(documentResult.data ?? []);
      if (courseResult.error) setError(courseResult.error.message);
      else setCourses(courseResult.data ?? []);
      if (sessionResult.error) setError(sessionResult.error.message);
      else setSessions(sessionResult.data ?? []);
    }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load documents."));
  }, []);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    setLoading(true);
    try {
      const result = await fetch("/api/documents/upload", { method: "POST", body: new FormData(formElement) });
      const payload = await result.json();
      if (!result.ok) throw new Error(payload.error ?? "Upload failed.");
      setDocuments((current) => [{ id: payload.id, filename: payload.filename, processing_status: "uploaded", processing_error: null, course_id: String(new FormData(formElement).get("courseId")) }, ...current]);
      formElement.reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  async function processDocument(documentId: string) {
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/documents/process", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documentId }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Processing failed.");
      setDocuments((current) => current.map((document) => document.id === documentId ? { ...document, processing_status: "completed", processing_error: null } : document));
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Processing failed.";
      setError(message);
      setDocuments((current) => current.map((document) => document.id === documentId ? { ...document, processing_status: "failed", processing_error: message } : document));
    } finally {
      setLoading(false);
    }
  }

  async function deleteDocument(documentId: string) {
    setError("");
    const response = await fetch(`/api/documents/${documentId}`, { method: "DELETE" });
    const payload = await response.json();
    if (!response.ok) { setError(payload.error ?? "Delete failed."); return; }
    setDocuments((current) => current.filter((document) => document.id !== documentId));
  }

  return (
    <div className="p-6 md:p-10">
      <h1 className="text-3xl font-bold">Course documents</h1>
      <form onSubmit={upload} className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-4">
        <select name="courseId" required className="rounded-lg border border-slate-300 px-3 py-2"><option value="">Select course</option>{courses.map((course) => <option value={course.id} key={course.id}>{course.course_code}</option>)}</select>
        <select name="documentType" className="rounded-lg border border-slate-300 px-3 py-2"><option value="lecture_notes">Lecture notes</option><option value="textbook">Textbook / reading</option><option value="past_questions">Past questions</option><option value="other">Other</option></select>
        <select name="readingSessionId" className="rounded-lg border border-slate-300 px-3 py-2"><option value="">No reading session</option>{sessions.map((session) => <option value={session.id} key={session.id}>{session.title}</option>)}</select>
        <input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required className="text-sm" />
        <button disabled={loading} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-60">{loading ? "Working..." : "Upload material"}</button>
      </form>
      <p className="mt-2 text-xs text-slate-500">PDF, JPG or PNG up to 25 MB.</p>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="mt-6 space-y-3">
        {documents.map((document) => <article className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4" key={document.id}><div><b>{document.filename}</b><p className="mt-1 text-sm capitalize text-slate-500">{courses.find((course) => course.id === document.course_id)?.course_code ?? "Course"} · {document.processing_status.replaceAll("_", " ")}</p>{document.processing_error && <p className="mt-1 text-xs text-red-600">{document.processing_error}</p>}</div><div className="flex gap-2">{document.processing_status !== "completed" && <button disabled={loading} onClick={() => void processDocument(document.id)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{document.processing_status === "failed" ? "Retry" : "Process"}</button>}<button disabled={loading} onClick={() => void deleteDocument(document.id)} className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700">Delete</button></div></article>)}
        {!documents.length && <p className="text-sm text-slate-500">No course documents uploaded yet.</p>}
      </div>
    </div>
  );
}
