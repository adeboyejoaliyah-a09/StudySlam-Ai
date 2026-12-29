import { NextResponse } from "next/server";
import { z } from "zod";
import { generateQuestions } from "@/lib/ai/provider";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  courseId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  durationMinutes: z.number().int().min(5).max(240),
  count: z.number().int().min(1).max(40),
  difficulty: z.array(z.enum(["easy", "medium", "hard"])).min(1),
  types: z.array(z.enum(["multiple_choice", "true_false", "fill_in_gap", "short_answer", "calculation"])).min(1),
  topic: z.string().trim().max(120).optional(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Check the test settings and try again.", details: parsed.error.flatten() }, { status: 400 });

  const { courseId } = parsed.data;
  const { data: enrollment } = await supabase.from("student_courses").select("id")
    .eq("student_id", user.id).eq("course_id", courseId).maybeSingle();
  if (!enrollment) return NextResponse.json({ error: "Course not found in your registered courses." }, { status: 403 });

  const { data: documents, error: documentsError } = await supabase.from("documents")
    .select("id").eq("course_id", courseId).eq("processing_status", "completed").limit(30);
  if (documentsError) return NextResponse.json({ error: documentsError.message }, { status: 500 });
  if (!documents?.length) return NextResponse.json({ error: "Upload and process course materials before generating a test." }, { status: 409 });
  const { data: chunks, error: chunksError } = await supabase.from("document_chunks")
    .select("content").in("document_id", documents.map((doc) => doc.id)).limit(80);
  if (chunksError) return NextResponse.json({ error: chunksError.message }, { status: 500 });
  const sourceText = (chunks ?? []).map((chunk) => chunk.content).join("\n\n").slice(0, 30000);
  if (!sourceText.trim()) return NextResponse.json({ error: "No searchable text exists for this course yet." }, { status: 409 });

  try {
    const questions = await generateQuestions({
      sourceText: `${parsed.data.topic ? `Focus on the topic: ${parsed.data.topic}\n` : ""}${sourceText}`,
      count: parsed.data.count,
      types: parsed.data.types,
      difficulty: parsed.data.difficulty,
    });

    const admin = createAdminClient();
    const topics = [...new Set(questions.map((question) => question.topic.trim()).filter(Boolean))];
    if (topics.length) {
      const { error: topicInsertError } = await admin.from("course_topics").upsert(
        topics.map((topic_name) => ({ course_id: courseId, topic_name })),
        { onConflict: "course_id,topic_name", ignoreDuplicates: true },
      );
      if (topicInsertError) throw new Error(topicInsertError.message);
    }
    const { data: topicRows, error: topicQueryError } = await admin.from("course_topics")
      .select("id,topic_name").eq("course_id", courseId).in("topic_name", topics);
    if (topicQueryError) throw new Error(topicQueryError.message);
    const topicIds = new Map((topicRows ?? []).map((topic) => [topic.topic_name, topic.id]));

    const { data: questionRows, error: questionError } = await supabase.from("questions").insert(
      questions.map((question) => ({
        course_id: courseId,
        topic_id: topicIds.get(question.topic) ?? null,
        question_text: question.question_text,
        question_type: question.question_type,
        options: question.options ?? null,
        correct_answer: question.correct_answer,
        explanation: question.explanation,
        difficulty: question.difficulty,
        marks: question.marks,
        source_document_id: documents[0].id,
        approval_status: "approved",
        owner_id: user.id,
      })),
    ).select("id,marks");
    if (questionError || !questionRows) throw new Error(questionError?.message ?? "Could not save practice questions.");

    const totalMarks = questionRows.reduce((total, question) => total + question.marks, 0);
    const { data: examination, error: examError } = await supabase.from("examinations").insert({
      course_id: courseId,
      title: parsed.data.title,
      description: `AI-generated practice test from your uploaded course materials${parsed.data.topic ? ` on ${parsed.data.topic}` : ""}.`,
      duration_minutes: parsed.data.durationMinutes,
      total_marks: totalMarks,
      status: "published",
      created_by: user.id,
      owner_id: user.id,
    }).select("id").single();
    if (examError || !examination) throw new Error(examError?.message ?? "Could not create the practice test.");

    const { error: linksError } = await supabase.from("examination_questions").insert(
      questionRows.map((question, index) => ({
        examination_id: examination.id,
        question_id: question.id,
        question_order: index + 1,
        marks: question.marks,
      })),
    );
    if (linksError) throw new Error(linksError.message);

    const { error: activityError } = await supabase.from("student_activity").insert({
      student_id: user.id,
      course_id: courseId,
      activity_type: "test_generated",
      description: `Generated practice test: ${parsed.data.title}`,
      reference_id: examination.id,
    });
    if (activityError) throw new Error(activityError.message);

    return NextResponse.json({ examinationId: examination.id, questionCount: questionRows.length }, { status: 201 });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Test generation failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
