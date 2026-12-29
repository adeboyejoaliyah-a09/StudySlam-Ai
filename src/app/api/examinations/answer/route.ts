import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  attemptId: z.string().uuid(),
  questionId: z.string().uuid(),
  answer: z.string().max(10000),
});

export async function PUT(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid answer." }, { status: 400 });

  const { data: attempt, error: attemptError } = await supabase.from("examination_attempts")
    .select("id,status,examination_id,started_at")
    .eq("id", parsed.data.attemptId).eq("student_id", user.id).single();
  if (attemptError || !attempt) return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  if (attempt.status !== "in_progress") return NextResponse.json({ error: "This attempt is no longer accepting answers." }, { status: 409 });

  const { data: exam } = await supabase.from("examinations")
    .select("duration_minutes,end_time").eq("id", attempt.examination_id).single();
  if (!exam) return NextResponse.json({ error: "Examination not found." }, { status: 404 });
  const deadline = new Date(exam.end_time ?? new Date(
    new Date(attempt.started_at).getTime() + exam.duration_minutes * 60_000,
  ).toISOString());
  if (Date.now() > deadline.getTime()) return NextResponse.json({ error: "Examination time has expired." }, { status: 409 });

  const { data: existing, error: existingError } = await supabase.from("student_answers")
    .select("id").eq("attempt_id", parsed.data.attemptId)
    .eq("question_id", parsed.data.questionId).maybeSingle();
  if (existingError) return NextResponse.json({ error: existingError.message }, { status: 500 });

  const { error } = existing
    ? await supabase.from("student_answers").update({ answer: parsed.data.answer })
      .eq("attempt_id", parsed.data.attemptId).eq("question_id", parsed.data.questionId)
    : await supabase.from("student_answers").insert({
      attempt_id: parsed.data.attemptId,
      question_id: parsed.data.questionId,
      answer: parsed.data.answer,
    });
  if (error) return NextResponse.json({ error: `Answer could not be saved: ${error.message}` }, { status: 500 });
  return NextResponse.json({ saved: true });
}
