import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { generateQuestions } from "@/lib/ai/provider";

const requestSchema = z.object({
  courseId: z.string().uuid(),
  documentId: z.string().uuid(),
  count: z.number().int().min(1).max(50),
  types: z.array(z.enum(["multiple_choice", "true_false", "fill_in_gap", "short_answer", "theory", "calculation"])).min(1),
  difficulties: z.array(z.enum(["easy", "medium", "hard"])).min(1),
  topicId: z.string().uuid().nullable().optional(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") return NextResponse.json({ error: "Administrator access required" }, { status: 403 });

  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid generation request", details: parsed.error.flatten() }, { status: 400 });

  const { data: chunk } = await supabase
    .from("document_chunks").select("content").eq("document_id", parsed.data.documentId).limit(1).single();
  if (!chunk?.content) return NextResponse.json({ error: "The document has not been processed successfully" }, { status: 409 });

  try {
    const questions = await generateQuestions({
      sourceText: chunk.content,
      count: parsed.data.count,
      types: parsed.data.types,
      difficulty: parsed.data.difficulties,
    });
    const { data, error } = await supabase.from("questions").insert(
      questions.map((question) => ({
        course_id: parsed.data.courseId,
        topic_id: parsed.data.topicId ?? null,
        question_text: question.question_text,
        question_type: question.question_type,
        options: question.options ?? null,
        correct_answer: question.correct_answer,
        explanation: question.explanation,
        difficulty: question.difficulty,
        marks: question.marks,
        source_document_id: parsed.data.documentId,
        approval_status: "pending",
      })),
    ).select("id");
    if (error) throw error;
    return NextResponse.json({ created: data?.length ?? 0 });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Question generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
