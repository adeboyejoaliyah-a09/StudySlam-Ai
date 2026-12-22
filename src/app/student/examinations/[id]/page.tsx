"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type ExamQuestion = { id: string; question_text: string; question_type: string; options: string[] | null; marks: number };
type StartedExam = { attemptId: string; title: string; deadline: string; questions: ExamQuestion[] };

export default function ExaminationInterface() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [exam, setExam] = useState<StartedExam | null>(null);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/examinations/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examinationId: params.id }) })
      .then(async (response) => ({ response, payload: await response.json() }))
      .then(({ response, payload }) => {
        if (!response.ok) throw new Error(payload.error ?? "Unable to start examination");
        setExam(payload);
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to start examination"));
  }, [params.id]);

  useEffect(() => {
    if (!exam) return;
    const update = () => setRemaining(Math.max(0, Math.floor((new Date(exam.deadline).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [exam]);

  useEffect(() => {
    if (exam && remaining === 0) void submit();
    // Submission is intentionally handled only after the started state exists.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, exam]);

  async function submit() {
    if (!exam || submitting) return;
    setSubmitting(true);
    const response = await fetch("/api/examinations/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId: exam.attemptId, answers }) });
    const payload = await response.json();
    if (!response.ok) setError(payload.error ?? "Submission failed");
    else router.push("/student/results");
  }

  if (error) return <main className="p-10"><p className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p></main>;
  if (!exam) return <main className="p-10 text-slate-500">Preparing examination...</main>;

  const question = exam.questions[current];
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <header className="mx-auto flex max-w-5xl items-center justify-between">
        <h1 className="text-xl font-bold">{exam.title}</h1>
        <div className="rounded-xl bg-white px-4 py-2 font-bold shadow"><span className="text-slate-500">Time</span> {minutes}:{seconds.toString().padStart(2, "0")}</div>
      </header>
      <div className="mx-auto mt-6 grid max-w-5xl gap-5 md:grid-cols-[1fr_220px]">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <p className="text-sm font-semibold text-indigo-600">Question {current + 1} of {exam.questions.length} · {question.marks} marks</p>
          <h2 className="mt-4 text-xl font-bold">{question.question_text}</h2>
          {question.options?.length ? (
            <div className="mt-6 space-y-3">{question.options.map((option) => <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 p-3" key={option}><input type="radio" name={question.id} checked={answers[question.id] === option} onChange={() => setAnswers({ ...answers, [question.id]: option })} />{option}</label>)}</div>
          ) : (
            <textarea className="mt-6 min-h-36 w-full rounded-lg border border-slate-300 p-3" value={answers[question.id] ?? ""} onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} />
          )}
        </section>
        <aside className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm font-semibold">Questions</p>
          <div className="mt-3 grid grid-cols-5 gap-2">{exam.questions.map((item, index) => <button key={item.id} onClick={() => setCurrent(index)} className={`rounded-lg border p-2 text-sm ${current === index ? "border-indigo-600 bg-indigo-50" : answers[item.id] ? "border-emerald-500" : "border-slate-200"}`}>{index + 1}</button>)}</div>
          <button onClick={submit} disabled={submitting} className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-60">{submitting ? "Submitting..." : "Submit examination"}</button>
        </aside>
      </div>
    </main>
  );
}
