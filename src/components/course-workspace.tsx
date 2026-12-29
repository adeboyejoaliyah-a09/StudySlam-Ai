"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type WorkspaceDocument = {
  id: string;
  filename: string;
  document_type: string;
  processing_status: string;
  processing_error: string | null;
  created_at: string;
  uploaded_by: string;
  analysis?: {
    topics: string[];
    concepts: string[];
    summary: string;
    questions: Array<{ question_text: string; question_type: string; topic: string | null }>;
  };
};
type WorkspaceExam = { id: string; title: string; duration_minutes: number };
type ChatMessage = { role: "user" | "assistant"; content: string; citations?: string[] };

export function CourseWorkspace(props: {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  documents: WorkspaceDocument[];
  analyses: Record<string, WorkspaceDocument["analysis"]>;
  examinations: WorkspaceExam[];
  topics: string[];
  initialMessages: ChatMessage[];
  studentId: string;
}) {
  const router = useRouter();
  const [documents, setDocuments] = useState(props.documents);
  const [messages, setMessages] = useState(props.initialMessages);
  const [uploading, setUploading] = useState(false);
  const [processingId, setProcessingId] = useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [error, setError] = useState("");
  const [assistantError, setAssistantError] = useState("");

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setUploading(true);
    const formElement = event.currentTarget;
    try {
      const form = new FormData(formElement);
      form.set("courseId", props.courseId);
      const response = await fetch("/api/course-documents", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Upload failed.");
      const uploaded = result.document as WorkspaceDocument;
      uploaded.analysis = undefined;
      setDocuments((current) => [uploaded, ...current]);
      formElement.reset();
      await processDocument(uploaded.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function processDocument(documentId: string) {
    setProcessingId(documentId);
    setError("");
    setDocuments((current) => current.map((doc) =>
      doc.id === documentId ? { ...doc, processing_status: "extracting", processing_error: null } : doc,
    ));
    try {
      const response = await fetch("/api/documents/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Processing failed.");
      setDocuments((current) => current.map((doc) =>
        doc.id === documentId ? { ...doc, processing_status: "completed", processing_error: null, analysis: result.analysis } : doc,
      ));
      router.refresh();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Processing failed.";
      setError(message);
      setDocuments((current) => current.map((doc) =>
        doc.id === documentId ? { ...doc, processing_status: "failed", processing_error: message } : doc,
      ));
    } finally {
      setProcessingId("");
    }
  }

  async function deleteDocument(document: WorkspaceDocument) {
    setError("");
    const response = await fetch(`/api/course-documents/${document.id}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) { setError(result.error ?? "Could not delete the file."); return; }
    setDocuments((current) => current.filter((item) => item.id !== document.id));
  }

  async function ask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAssistantError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const question = String(form.get("question") ?? "").trim();
    if (!question) return;
    setMessages((current) => [...current, { role: "user", content: question }]);
    formElement.reset();
    setAssistantBusy(true);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: props.courseId, question }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Assistant request failed.");
      setMessages((current) => [...current, { role: "assistant", content: result.answer, citations: result.citations }]);
    } catch (caught) {
      setAssistantError(caught instanceof Error ? caught.message : "Assistant request failed.");
    } finally {
      setAssistantBusy(false);
    }
  }

  async function generateTest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setTestBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/student-tests/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: props.courseId,
          title: form.get("title"),
          durationMinutes: Number(form.get("durationMinutes")),
          count: Number(form.get("count")),
          topic: form.get("topic"),
          types: form.getAll("types"),
          difficulty: form.getAll("difficulty"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Test generation failed.");
      router.push(`/student/examinations/${result.examinationId}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Test generation failed.");
      setTestBusy(false);
    }
  }

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">{props.courseCode}</p>
        <h1 className="mt-1 text-3xl font-bold">{props.courseTitle}</h1>
        <p className="mt-2 text-slate-500">Your materials, AI tutor and practice tests for this course.</p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold">Course documents</h2>
        <form onSubmit={upload} className="mt-4 grid gap-3 md:grid-cols-[1fr_2fr_auto]">
          <select name="documentType" required className="rounded-lg border border-slate-300 px-3 py-2">
            <option value="lecture_notes">Lecture notes</option><option value="textbook">Textbook / reading</option><option value="past_questions">Past questions</option><option value="other">Other</option>
          </select>
          <input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required className="rounded-lg border border-slate-300 p-2 text-sm" />
          <button disabled={uploading} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-60">{uploading ? "Uploading and processing..." : "Upload material"}</button>
        </form>
        <p className="mt-2 text-xs text-slate-500">PDF, JPG or PNG up to 25 MB. Scanned pages are processed with AI OCR.</p>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="mt-5 divide-y divide-slate-100">
          {documents.map((doc) => (
            <article className="flex flex-wrap items-center justify-between gap-3 py-4" key={doc.id}>
              <div className="min-w-0"><b className="break-all">{doc.filename}</b><p className="mt-1 text-sm capitalize text-slate-500">{doc.document_type.replaceAll("_", " ")} · {doc.processing_status}</p>{doc.processing_error && <p className="text-xs text-red-600">{doc.processing_error}</p>}</div>
              <div className="flex gap-2">
                {doc.processing_status !== "completed" && doc.uploaded_by === props.studentId && <button disabled={processingId === doc.id} onClick={() => void processDocument(doc.id)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{processingId === doc.id ? "Processing..." : "Process / retry"}</button>}
                {doc.uploaded_by === props.studentId && <button onClick={() => void deleteDocument(doc)} className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700">Delete</button>}
              </div>
            </article>
          ))}
          {!documents.length && <p className="py-4 text-sm text-slate-500">No course materials uploaded yet.</p>}
        </div>
        {Object.entries(props.analyses).map(([documentId, analysis]) => analysis && (
          <article className="mt-4 rounded-xl bg-indigo-50 p-4" key={documentId}>
            <h3 className="font-semibold">{documents.find((doc) => doc.id === documentId)?.filename} · extracted overview</h3>
            <p className="mt-2 text-sm text-slate-700">{analysis.summary}</p>
            {analysis.topics.length > 0 && <p className="mt-2 text-sm"><b>Topics:</b> {analysis.topics.join(", ")}</p>}
            {analysis.questions.length > 0 && <p className="mt-2 text-sm"><b>Past questions detected:</b> {analysis.questions.length}</p>}
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold">Generate a practice test</h2>
        <p className="mt-1 text-sm text-slate-500">Questions are generated from processed materials and saved as a private test for you.</p>
        <form onSubmit={generateTest} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input name="title" defaultValue={`${props.courseCode} practice`} required maxLength={120} className="rounded-lg border border-slate-300 px-3 py-2" aria-label="Test title" />
            <input name="topic" list="course-topics" placeholder="Any topic" className="rounded-lg border border-slate-300 px-3 py-2" aria-label="Topic" />
            <datalist id="course-topics">{props.topics.map((topic) => <option value={topic} key={topic} />)}</datalist>
            <label className="flex items-center gap-2 text-sm">Questions<input name="count" type="number" defaultValue={10} min={1} max={40} required className="w-20 rounded-lg border border-slate-300 px-2 py-2" /></label>
            <label className="flex items-center gap-2 text-sm">Minutes<input name="durationMinutes" type="number" defaultValue={20} min={5} max={240} required className="w-20 rounded-lg border border-slate-300 px-2 py-2" /></label>
          </div>
          <fieldset><legend className="text-sm font-semibold">Difficulty</legend><div className="mt-2 flex flex-wrap gap-4 text-sm">{["easy","medium","hard"].map((item) => <label className="flex items-center gap-2" key={item}><input type="checkbox" name="difficulty" value={item} defaultChecked={item === "medium"} />{item}</label>)}</div></fieldset>
          <fieldset><legend className="text-sm font-semibold">Question types</legend><div className="mt-2 flex flex-wrap gap-4 text-sm">{[["multiple_choice","Multiple choice"],["true_false","True / false"],["fill_in_gap","Fill in"],["short_answer","Short answer"],["calculation","Calculation"]].map(([value,label]) => <label className="flex items-center gap-2" key={value}><input type="checkbox" name="types" value={value} defaultChecked={value === "multiple_choice"} />{label}</label>)}</div></fieldset>
          <button disabled={testBusy} className="rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-60">{testBusy ? "Generating test..." : "Generate and start test"}</button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold">Published course tests</h2>
        <div className="mt-3 space-y-3">
          {props.examinations.map((exam) => <article className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4" key={exam.id}><div><b>{exam.title}</b><p className="text-sm text-slate-500">{exam.duration_minutes} minutes</p></div><button onClick={() => router.push(`/student/examinations/${exam.id}`)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Take test</button></article>)}
          {!props.examinations.length && <p className="text-sm text-slate-500">No published tests for this course yet.</p>}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold">Course AI assistant</h2>
        <div className="mt-4 max-h-96 space-y-3 overflow-y-auto" aria-live="polite">
          {messages.map((message, index) => <article key={`${index}-${message.role}`} className={`max-w-3xl rounded-xl p-4 ${message.role === "user" ? "ml-auto bg-indigo-50" : "bg-slate-50"}`}><p className="whitespace-pre-wrap text-sm">{message.content}</p>{message.citations?.length ? <p className="mt-3 text-xs text-slate-500">Sources: {message.citations.join("; ")}</p> : null}</article>)}
          {!messages.length && <p className="text-sm text-slate-500">Ask for explanations, summaries, worked examples, or revision notes grounded in your processed course documents.</p>}
        </div>
        {assistantError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{assistantError}</p>}
        <form onSubmit={ask} className="mt-4 flex gap-2">
          <input name="question" maxLength={2000} required placeholder="Ask about your course materials..." className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-3" />
          <button disabled={assistantBusy} className="rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-60">{assistantBusy ? "Thinking..." : "Ask"}</button>
        </form>
      </section>
    </div>
  );
}
