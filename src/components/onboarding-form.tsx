"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type RegistrationCourse = { course_code: string; course_title: string };

export function OnboardingForm() {
  const router = useRouter();
  const [courses, setCourses] = useState<RegistrationCourse[]>([]);
  const [documentId, setDocumentId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function extract(formElement: HTMLFormElement) {
    setError("");
    setNotice("");
    setDocumentId("");
    setCourses([]);
    setBusy(true);
    try {
      const response = await fetch("/api/onboarding/extract", {
        method: "POST",
        body: new FormData(formElement),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.documentId) setDocumentId(result.documentId);
        throw new Error(result.error ?? "Could not read the registration document.");
      }
      setDocumentId(result.documentId);
      setCourses(result.courses);
      setNotice(result.courses.length
        ? `Found ${result.courses.length} courses. Review and edit them before saving.`
        : "No courses were detected. Add course codes and titles manually before saving.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Course extraction failed.");
    } finally {
      setBusy(false);
    }
  }

  function updateCourse(index: number, field: keyof RegistrationCourse, value: string) {
    setCourses((items) => items.map((course, itemIndex) =>
      itemIndex === index ? { ...course, [field]: value } : course,
    ));
  }

  async function complete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          school: form.get("school"),
          faculty: form.get("faculty"),
          department: form.get("department"),
          academicLevel: form.get("academicLevel"),
          registrationDocumentId: documentId,
          courses,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save your profile.");
      router.replace("/student");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save onboarding.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">First-time setup</p>
      <h1 className="mt-2 text-3xl font-bold">Set up your student profile</h1>
      <p className="mt-2 text-slate-600">Add your academic details and upload your registration slip. We’ll extract your courses for you to review.</p>

      <form onSubmit={complete} className="mt-7 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
        <label className="text-sm font-semibold">School / Institution<input name="school" required minLength={2} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" /></label>
        <label className="text-sm font-semibold">Faculty<input name="faculty" required minLength={2} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" /></label>
        <label className="text-sm font-semibold">Department<input name="department" required minLength={2} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" /></label>
        <label className="text-sm font-semibold">Academic level<select name="academicLevel" required className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3"><option value="">Choose level</option>{["100","200","300","400","500","600","Postgraduate","Other"].map((level) => <option key={level}>{level}</option>)}</select></label>

        <div className="sm:col-span-2">
          <label className="text-sm font-semibold">Course registration document (PDF, JPG or PNG)<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required className="mt-2 block w-full rounded-lg border border-slate-300 p-3 text-sm" /></label>
          <button type="button" disabled={busy} onClick={(event) => {
            const form = event.currentTarget.form;
            if (form) void extract(form);
          }} className="mt-3 rounded-lg border border-indigo-200 px-4 py-2 font-semibold text-indigo-700 disabled:opacity-60">
            {busy && !documentId ? "Reading document..." : "Upload and extract courses"}
          </button>
        </div>

        {documentId && (
          <div className="sm:col-span-2">
            <h2 className="font-bold">Review extracted courses</h2>
            {!courses.length && <p className="mt-2 text-sm text-slate-500">Add at least one course manually to continue.</p>}
            <div className="mt-3 space-y-3">
              {courses.map((course, index) => (
                <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]" key={`${index}-${course.course_code}`}>
                  <input aria-label="Course code" value={course.course_code} onChange={(event) => updateCourse(index, "course_code", event.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2" />
                  <input aria-label="Course title" value={course.course_title} onChange={(event) => updateCourse(index, "course_title", event.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2" />
                  <button type="button" onClick={() => setCourses((items) => items.filter((_, itemIndex) => itemIndex !== index))} className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700">Remove</button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setCourses((items) => [...items, { course_code: "", course_title: "" }])} className="mt-3 text-sm font-semibold text-indigo-700">+ Add a course manually</button>
          </div>
        )}

        {error && <p role="alert" className="sm:col-span-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="sm:col-span-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
        <button disabled={busy || !documentId || courses.length === 0} className="sm:col-span-2 rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy && documentId ? "Saving profile..." : "Save profile and courses"}</button>
      </form>
    </div>
  );
}
