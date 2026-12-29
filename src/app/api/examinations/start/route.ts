import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const parsed = z.object({ examinationId: z.string().uuid() }).safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid examination" }, { status: 400 });

  const now = new Date();
  const { data: examination, error } = await supabase
    .from("examinations")
    .select("id,title,duration_minutes,status,start_time,end_time,randomise_order,course_id")
    .eq("id", parsed.data.examinationId)
    .single();
  if (error || !examination) return NextResponse.json({ error: "Examination not found" }, { status: 404 });
  if (examination.status !== "published") return NextResponse.json({ error: "Examination is not published" }, { status: 409 });
  if (examination.start_time && now < new Date(examination.start_time)) return NextResponse.json({ error: "Examination has not started" }, { status: 409 });
  if (examination.end_time && now > new Date(examination.end_time)) return NextResponse.json({ error: "Examination has ended" }, { status: 409 });

  const { data: enrollment } = await supabase.from("student_courses").select("id")
    .eq("student_id", user.id).eq("course_id", examination.course_id).maybeSingle();
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!enrollment && profile?.role !== "admin") {
    const { data: ownExam } = await supabase.from("examinations").select("owner_id")
      .eq("id", examination.id).eq("owner_id", user.id).maybeSingle();
    if (!ownExam) return NextResponse.json({ error: "Register for this course before taking its examination." }, { status: 403 });
  }

  let { data: attempt } = await supabase
    .from("examination_attempts")
    .select("id,status,started_at")
    .eq("examination_id", examination.id)
    .eq("student_id", user.id)
    .maybeSingle();
  if (!attempt) {
    const { data: created, error: createError } = await supabase
      .from("examination_attempts")
      .insert({ examination_id: examination.id, student_id: user.id })
      .select("id,status,started_at")
      .single();
    if (createError) return NextResponse.json({ error: createError.message }, { status: 409 });
    attempt = created;
  }
  if (attempt.status !== "in_progress") return NextResponse.json({ error: "Examination already submitted" }, { status: 409 });

  const { data: examQuestions } = await supabase
    .from("examination_questions")
    .select("question_id,marks,question_order,questions(id,question_text,question_type,options,marks)")
    .eq("examination_id", examination.id)
    .order("question_order");
  if (!examQuestions?.length) return NextResponse.json({ error: "This examination has no questions." }, { status: 409 });

  const { data: savedAnswers, error: answersError } = await supabase.from("student_answers")
    .select("question_id,answer").eq("attempt_id", attempt.id);
  if (answersError) return NextResponse.json({ error: answersError.message }, { status: 500 });
  const answers = Object.fromEntries((savedAnswers ?? []).map((answer) => [answer.question_id, answer.answer]));

  const questions = (examQuestions ?? []).map((item) => ({
    id: item.question_id,
    marks: item.marks,
    order: item.question_order,
    ...(item.questions as unknown as { question_text: string; question_type: string; options: string[] | null }),
  }));
  if (examination.randomise_order) questions.sort(() => Math.random() - 0.5);
  const deadline = new Date(examination.end_time ??
    new Date(new Date(attempt.started_at).getTime() + examination.duration_minutes * 60_000).toISOString());

  return NextResponse.json({
    attemptId: attempt.id,
    title: examination.title,
    durationMinutes: examination.duration_minutes,
    deadline: deadline.toISOString(),
    answers,
    questions,
  });
}
