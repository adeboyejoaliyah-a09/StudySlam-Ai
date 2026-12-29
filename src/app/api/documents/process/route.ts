import { NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";
import { createClient } from "@/lib/supabase/server";
import { analyzeAcademicFile } from "@/lib/ai/provider";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  let documentId: string;
  try {
    const body = await request.json() as { documentId?: string };
    if (!body.documentId) return NextResponse.json({ error: "documentId is required" }, { status: 400 });
    documentId = body.documentId;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { data: document, error: documentError } = await supabase.from("documents")
    .select("id,filename,file_url,mime_type,course_id,uploaded_by,document_type")
    .eq("id", documentId).single();
  if (documentError || !document) return NextResponse.json({ error: "Document not found or access denied." }, { status: 404 });

  const { error: statusError } = await supabase.from("documents").update({
    processing_status: "extracting",
    processing_error: null,
    processing_started_at: new Date().toISOString(),
  }).eq("id", documentId);
  if (statusError) return NextResponse.json({ error: `Could not start processing: ${statusError.message}` }, { status: 500 });

  let parser: PDFParse | undefined;
  try {
    const { data: blob, error: downloadError } = await supabase.storage
      .from("academic-documents").download(document.file_url);
    if (downloadError || !blob) throw new Error(downloadError?.message ?? "Could not download the stored document.");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const file = new File([bytes], document.filename, { type: document.mime_type });
    let extractedText = "";
    let pageChunks: Array<{ content: string; page_number: number | null }> = [];

    if (document.mime_type === "application/pdf") {
      parser = new PDFParse({ data: bytes });
      const parsed = await parser.getText();
      extractedText = parsed.text.trim();
      pageChunks = parsed.pages
        .map((page) => ({ content: page.text.trim(), page_number: page.num }))
        .filter((page) => page.content.length > 0);
    }

    const { error: analyzingError } = await supabase.from("documents")
      .update({ processing_status: "analyzing" }).eq("id", documentId);
    if (analyzingError) throw new Error(analyzingError.message);

    const analysis = await analyzeAcademicFile(file, extractedText || undefined);
    const searchableText = analysis.recognized_text || extractedText;
    if (!searchableText.trim()) throw new Error("No readable text was extracted. Try a higher-resolution scan.");
    if (!pageChunks.length) {
      const chunks = searchableText.match(/[\s\S]{1,3500}/g) ?? [];
      pageChunks = chunks.map((content) => ({ content, page_number: null }));
    }

    const { error: deleteChunksError } = await supabase.from("document_chunks").delete().eq("document_id", documentId);
    if (deleteChunksError) throw new Error(`Could not replace old extracted text: ${deleteChunksError.message}`);
    const { error: deleteAnalysisError } = await supabase.from("document_analysis").delete().eq("document_id", documentId);
    if (deleteAnalysisError) throw new Error(`Could not replace old document analysis: ${deleteAnalysisError.message}`);
    const { error: chunksError } = await supabase.from("document_chunks").insert(
      pageChunks.map((chunk) => ({ document_id: documentId, ...chunk })),
    );
    if (chunksError) throw new Error(`Could not save searchable text: ${chunksError.message}`);

    const { error: analysisError } = await supabase.from("document_analysis").insert({
      document_id: documentId,
      extracted_topics: analysis.extracted_topics,
      important_concepts: analysis.important_concepts,
      key_formulas: analysis.key_formulas,
      analysis_summary: analysis.analysis_summary,
      detected_questions: analysis.detected_questions,
      question_patterns: analysis.question_patterns,
    });
    if (analysisError) throw new Error(`Could not save document analysis: ${analysisError.message}`);

    const topicNames = [...new Set(analysis.extracted_topics.map((topic) => topic.trim()).filter(Boolean))];
    if (topicNames.length) {
      const { data: existingTopics, error: existingTopicsError } = await supabase.from("course_topics")
        .select("topic_name").eq("course_id", document.course_id).in("topic_name", topicNames);
      if (existingTopicsError) throw new Error(`Could not check existing course topics: ${existingTopicsError.message}`);
      const existingTopicNames = new Set((existingTopics ?? []).map((topic) => topic.topic_name));
      const missingTopics = topicNames.filter((topic) => !existingTopicNames.has(topic));
      if (missingTopics.length) {
        const { error: topicInsertError } = await supabase.from("course_topics").insert(
          missingTopics.map((topic_name) => ({ course_id: document.course_id, topic_name })),
        );
        if (topicInsertError) throw new Error(`Could not organize extracted topics: ${topicInsertError.message}`);
      }
    }

    if (document.document_type === "past_questions" && analysis.question_patterns.length) {
      const { error: patternsError } = await supabase.from("question_patterns").insert(
        analysis.question_patterns.map((pattern) => ({
          course_id: document.course_id,
          question_type: pattern.question_type,
          difficulty: pattern.difficulty,
          frequency: pattern.frequency,
          pattern_description: `${pattern.topic ? `${pattern.topic}: ` : ""}${pattern.pattern_description}`,
        })),
      );
      if (patternsError) throw new Error(`Could not save examination patterns: ${patternsError.message}`);
    }

    const { error: completeError } = await supabase.from("documents").update({
      processing_status: "completed",
      processing_error: null,
      processed_at: new Date().toISOString(),
    }).eq("id", documentId);
    if (completeError) throw new Error(completeError.message);

    return NextResponse.json({
      status: "completed",
      pages: pageChunks.length,
      topics: analysis.extracted_topics.length,
      detectedQuestions: analysis.detected_questions.length,
      analysis: {
        extractedTopics: analysis.extracted_topics,
        importantConcepts: analysis.important_concepts,
        summary: analysis.analysis_summary,
        detectedQuestions: analysis.detected_questions,
        questionPatterns: analysis.question_patterns,
      },
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Document processing failed.";
    const { error: failedStatusError } = await supabase.from("documents").update({
      processing_status: "failed",
      processing_error: message,
    }).eq("id", documentId);
    if (failedStatusError) {
      return NextResponse.json({ error: `${message}; status update failed: ${failedStatusError.message}` }, { status: 500 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    await parser?.destroy();
  }
}
