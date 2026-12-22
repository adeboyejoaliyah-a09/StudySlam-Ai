import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { gradeObjectiveAnswer } from "@/lib/grading";

const submissionSchema = z.object({
  attemptId: z.string().uuid(),
  answers: z.record(z.string(), z.string()),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const parsed = submissionSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid submission" }, { status: 400 });

  const { data: attempt, error: attemptError } = await supabase
    .from("examination_attempts")
    .select("id,examination_id,status,started_at")
    .eq("id", parsed.data.attemptId)
    .eq("student_id", user.id)
    .single();
  if (attemptError || !attempt) return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  if (attempt.status !== "in_progress") return NextResponse.json({ error: "Attempt was already submitted" }, { status: 409 });

  const { data: examination } = await supabase
    .from("examinations")
    .select("id,duration_minutes,status,end_time,course_id,reading_session_id,total_marks")
    .eq("id", attempt.examination_id)
    .single();
  if (!examination || examination.status !== "published") {
    return NextResponse.json({ error: "Examination is not available" }, { status: 409 });
  }

  const deadline = new Date(
    examination.end_time ??
    new Date(new Date(attempt.started_at).getTime() + examination.duration_minutes * 60_000).toISOString(),
  );
  if (Date.now() > deadline.getTime()) {
    await supabase.from("examination_attempts").update({ status: "expired", submitted_at: new Date().toISOString() }).eq("id", attempt.id);
    return NextResponse.json({ error: "Examination time has expired" }, { status: 409 });
  }

  const { data: examQuestions, error: questionsError } = await supabase
    .from("examination_questions")
    .select("question_id,marks,questions(question_text,question_type,correct_answer,explanation)")
    .eq("examination_id", examination.id);
  if (questionsError) return NextResponse.json({ error: "Unable to load examination questions" }, { status: 500 });

  let totalScore = 0;
  let totalMarks = 0;
  for (const examQuestion of examQuestions ?? []) {
    const question = examQuestion.questions as unknown as {
      question_type: "multiple_choice" | "true_false" | "fill_in_gap" | "short_answer" | "theory" | "calculation";
      correct_answer: string;
      explanation: string;
    };
    const answer = parsed.data.answers[examQuestion.question_id] ?? "";
    const marks = Number(examQuestion.marks);
    totalMarks += marks;
    const grading = gradeObjectiveAnswer({
      question_type: question.question_type,
      correct_answer: question.correct_answer,
      marks,
    }, answer);
    totalScore += grading.marksAwarded;
    await supabase.from("student_answers").upsert({
      attempt_id: attempt.id,
      question_id: examQuestion.question_id,
      answer,
      marks_awarded: grading.marksAwarded,
      is_correct: question.question_type === "short_answer" || question.question_type === "theory" ? null : grading.isCorrect,
      feedback: question.question_type === "short_answer" || question.question_type === "theory"
        ? "Pending administrator or AI-assisted review."
        : question.explanation,
      confidence: grading.confidence,
      needs_review: question.question_type === "short_answer" || question.question_type === "theory",
    }, { onConflict: "attempt_id,question_id" });
  }

  const percentage = totalMarks > 0 ? (totalScore / totalMarks) * 100 : 0;
  await supabase.from("examination_attempts").update({
    score: totalScore,
    percentage,
    submitted_at: new Date().toISOString(),
    status: "submitted",
  }).eq("id", attempt.id);
  await supabase.from("leaderboard_scores").insert({
    student_id: user.id,
    course_id: examination.course_id,
    reading_session_id: examination.reading_session_id,
    examination_id: examination.id,
    points: totalScore * 10 + percentage,
  });

  return NextResponse.json({ score: totalScore, totalMarks, percentage });
}
