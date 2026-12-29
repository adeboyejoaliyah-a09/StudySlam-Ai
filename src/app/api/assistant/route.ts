import { NextResponse } from "next/server";
import { z } from "zod";
import { answerFromMaterials } from "@/lib/ai/provider";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  courseId: z.string().uuid(),
  question: z.string().trim().min(2).max(2000),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Enter a course question (up to 2,000 characters)." }, { status: 400 });
  const { courseId, question } = parsed.data;

  const { data: enrollment } = await supabase.from("student_courses").select("id")
    .eq("student_id", user.id).eq("course_id", courseId).maybeSingle();
  if (!enrollment) return NextResponse.json({ error: "Course not found in your registered courses." }, { status: 403 });

  const { data: docs, error: docsError } = await supabase.from("documents")
    .select("id,filename")
    .eq("course_id", courseId)
    .eq("processing_status", "completed")
    .limit(40);
  if (docsError) return NextResponse.json({ error: docsError.message }, { status: 500 });
  if (!docs?.length) return NextResponse.json({ error: "Upload and process course materials before asking questions." }, { status: 409 });

  const { data: chunks, error: chunksError } = await supabase.from("document_chunks")
    .select("document_id,page_number,content")
    .in("document_id", docs.map((doc) => doc.id))
    .limit(150);
  if (chunksError) return NextResponse.json({ error: chunksError.message }, { status: 500 });
  const terms = question.toLowerCase().split(/\W+/).filter((term) => term.length > 2);
  const ranked = (chunks ?? [])
    .map((chunk) => ({
      ...chunk,
      filename: docs.find((doc) => doc.id === chunk.document_id)?.filename ?? "Course material",
      score: terms.reduce((score, term) => score + (chunk.content.toLowerCase().includes(term) ? 1 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
  const context = ranked.map(({ filename, page_number, content }) => ({ filename, page_number, content }));

  const { error: logQuestionError } = await supabase.from("course_assistant_messages").insert({
    student_id: user.id, course_id: courseId, role: "user", content: question,
  });
  if (logQuestionError) return NextResponse.json({ error: logQuestionError.message }, { status: 500 });

  try {
    const response = await answerFromMaterials(question, context);
    const citations = ranked.map((item) => `${item.filename}${item.page_number ? `, page ${item.page_number}` : ""}`);
    const { error: saveError } = await supabase.from("course_assistant_messages").insert({
      student_id: user.id,
      course_id: courseId,
      role: "assistant",
      content: response.answer,
      citations,
    });
    if (saveError) throw new Error(saveError.message);
    return NextResponse.json({ answer: response.answer, citations });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "The course assistant could not answer.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
