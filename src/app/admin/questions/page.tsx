import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";

export default async function QuestionBankPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/student");
  const { data: questions, error: questionsError } = await createAdminClient()
    .from("questions")
    .select("id,question_text,question_type,difficulty,marks,approval_status,correct_answer,explanation")
    .order("created_at", { ascending: false });
  if (questionsError) throw new Error(`Could not load question review queue: ${questionsError.message}`);

  async function setApproval(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const id = String(formData.get("id"));
    const status = String(formData.get("status"));
    if (!["approved", "rejected"].includes(status)) throw new Error("Invalid approval status");
    const { error } = await supabase.from("questions").update({ approval_status: status }).eq("id", id);
    if (error) throw new Error(error.message);
  }

  return (
    <AppShell role="admin" name={profile.full_name}>
      <div className="p-6 md:p-10">
        <h1 className="text-3xl font-bold">Question bank</h1>
        <p className="mt-2 text-sm text-slate-500">Generated questions remain pending until an administrator approves them.</p>
        <div className="mt-6 space-y-3">
          {questions?.map((question) => <article className="rounded-xl border border-slate-200 bg-white p-5" key={question.id}><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase text-indigo-600">{question.question_type.replace("_", " ")} · {question.difficulty} · {question.marks} marks</p><h2 className="mt-2 font-semibold">{question.question_text}</h2><p className="mt-3 text-sm"><b>Expected answer:</b> {question.correct_answer}</p><p className="mt-1 text-sm text-slate-600">{question.explanation}</p></div><span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize">{question.approval_status}</span></div>{question.approval_status === "pending" && <form action={setApproval} className="mt-4 flex gap-2"><input type="hidden" name="id" value={question.id} /><button name="status" value="approved" className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white">Approve</button><button name="status" value="rejected" className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700">Reject</button></form>}</article>)}
          {!questions?.length && <p className="text-sm text-slate-500">No generated questions yet.</p>}
        </div>
      </div>
    </AppShell>
  );
}
