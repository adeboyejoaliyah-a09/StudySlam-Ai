import { NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";
import { createClient } from "@/lib/supabase/server";
import { generateDocumentAnalysis } from "@/lib/ai/provider";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") return NextResponse.json({ error: "Administrator access required" }, { status: 403 });

  const { documentId } = await request.json() as { documentId?: string };
  if (!documentId) return NextResponse.json({ error: "documentId is required" }, { status: 400 });

  const { data: document, error: documentError } = await supabase
    .from("documents").select("id,file_url").eq("id", documentId).single();
  if (documentError || !document) return NextResponse.json({ error: "Document not found" }, { status: 404 });

  await supabase.from("documents").update({ processing_status: "extracting", processing_error: null }).eq("id", documentId);
  try {
    const { data: file, error: downloadError } = await supabase.storage
      .from("academic-documents").download(document.file_url);
    if (downloadError || !file) throw new Error(downloadError?.message ?? "Unable to download document");
    const parser = new PDFParse({ data: new Uint8Array(await file.arrayBuffer()) });
    const parsed = await parser.getText();
    await parser.destroy();
    const text = parsed.text.trim();
    if (!text) throw new Error("No text could be extracted. OCR is required for this scanned PDF.");

    await supabase.from("documents").update({ processing_status: "analyzing" }).eq("id", documentId);
    const analysis = await generateDocumentAnalysis(text);
    await supabase.from("document_chunks").insert({
      document_id: documentId,
      content: text.slice(0, 100000),
      page_number: parsed.total ? 1 : null,
    });
    await supabase.from("document_analysis").insert({
      document_id: documentId,
      extracted_topics: analysis.extracted_topics,
      important_concepts: analysis.important_concepts,
      key_formulas: analysis.key_formulas,
      analysis_summary: analysis.analysis_summary,
    });
    await supabase.from("documents").update({ processing_status: "completed" }).eq("id", documentId);
    return NextResponse.json({ status: "completed", pages: parsed.total, analysis });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Document processing failed";
    await supabase.from("documents").update({ processing_status: "failed", processing_error: message }).eq("id", documentId);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
