import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { gradeObjectiveAnswer } from "@/lib/grading";

const requestSchema = z.object({ attemptId: z.string().uuid() });

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid attempt." }, { status: 400 });

  try {
    const admin = createAdminClient();
    const { data: attempt, error: attemptError } = await admin.from("examination_attempts")
      .select("id,examination_id,status,started_at,student_id")
      .eq("id", parsed.data.attemptId).eq("student_id", user.id).single();
    if (attemptError || !attempt) return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
    if (attempt.status !== "in_progress") return NextResponse.json({ error: "Attempt was already submitted." }, { status: 409 });

    const { data: exam, error: examError } = await admin.from("examinations")
      .select("id,duration_minutes,status,end_time,course_id,reading_session_id")
      .eq("id", attempt.examination_id).single();
    if (examError || !exam || exam.status !== "published") {
      return NextResponse.json({ error: "Examination is not available." }, { status: 409 });
    }

    const { data: claim, error: claimError } = await admin.from("examination_attempts")
      .update({ status: "submitted", submitted_at: new Date().toISOString() })
      .eq("id", attempt.id).eq("status", "in_progress").select("id").maybeSingle();
    if (claimError || !claim) return NextResponse.json({ error: "Attempt is already being submitted." }, { status: 409 });

    const deadline = new Date(exam.end_time ?? new Date(
      new Date(attempt.started_at).getTime() + exam.duration_minutes * 60_000,
    ).toISOString());
    const timedOut = Date.now() > deadline.getTime();
    const [{ data: examQuestions, error: questionsError }, { data: savedAnswers, error: answersError }] = await Promise.all([
      admin.from("examination_questions")
        .select("question_id,marks,questions(question_type,correct_answer,explanation)")
        .eq("examination_id", exam.id),
      admin.from("student_answers").select("question_id,answer").eq("attempt_id", attempt.id),
    ]);
    if (questionsError) throw new Error(questionsError.message);
    if (answersError) throw new Error(answersError.message);
    if (!examQuestions?.length) throw new Error("This examination has no questions.");

    const answerMap = new Map((savedAnswers ?? []).map((answer) => [answer.question_id, answer.answer]));
    let score = 0;
    let totalMarks = 0;
    const gradedAnswers = examQuestions.map((item) => {
      const question = item.questions as unknown as {
        question_type: "multiple_choice" | "true_false" | "fill_in_gap" | "short_answer" | "theory" | "calculation";
        correct_answer: string;
        explanation: string;
      };
      const answer = answerMap.get(item.question_id) ?? "";
      const marks = Number(item.marks);
      totalMarks += marks;
      const grading = gradeObjectiveAnswer({
        question_type: question.question_type,
        correct_answer: question.correct_answer,
        marks,
      }, answer);
      score += grading.marksAwarded;
      return {
        attempt_id: attempt.id,
        question_id: item.question_id,
        answer,
        marks_awarded: grading.marksAwarded,
        is_correct: question.question_type === "theory" ? null : grading.isCorrect,
        feedback: question.question_type === "theory"
          ? "This written response requires instructor review."
          : question.explanation,
        confidence: grading.confidence,
        needs_review: question.question_type === "theory",
      };
    });

    const percentage = totalMarks ? (score / totalMarks) * 100 : 0;
    const { error: saveAnswersError } = await admin.from("student_answers")
      .upsert(gradedAnswers, { onConflict: "attempt_id,question_id" });
    if (saveAnswersError) throw new Error(saveAnswersError.message);
    const { error: saveAttemptError } = await admin.from("examination_attempts").update({
      score,
      percentage,
      status: "submitted",
      submitted_at: new Date().toISOString(),
    }).eq("id", attempt.id);
    if (saveAttemptError) throw new Error(saveAttemptError.message);
    const { error: rankError } = await admin.from("leaderboard_scores").upsert({
      student_id: user.id,
      course_id: exam.course_id,
      reading_session_id: exam.reading_session_id,
      examination_id: exam.id,
      points: score * 10 + percentage,
    }, { onConflict: "examination_id,student_id" });
    if (rankError) throw new Error(rankError.message);
    const { error: activityError } = await admin.from("student_activity").insert({
      student_id: user.id,
      course_id: exam.course_id,
      activity_type: "test_submitted",
      description: `Completed ${examQuestions.length}-question practice test with ${percentage.toFixed(1)}%.`,
      reference_id: exam.id,
    });
    if (activityError) throw new Error(activityError.message);

    return NextResponse.json({ attemptId: attempt.id, score, totalMarks, percentage, timedOut });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Submission failed.";
    const admin = createAdminClient();
    await admin.from("examination_attempts")
      .update({ status: "in_progress", submitted_at: null })
      .eq("id", parsed.data.attemptId).eq("student_id", user.id).eq("status", "submitted");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
