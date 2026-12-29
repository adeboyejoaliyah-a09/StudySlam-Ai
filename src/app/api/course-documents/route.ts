import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeStorageName, validateAcademicFile } from "@/lib/files";

const documentTypes = new Set(["lecture_notes", "textbook", "past_questions", "other"]);

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const form = await request.formData();
  const file = form.get("file");
  const courseId = String(form.get("courseId") ?? "");
  const documentType = String(form.get("documentType") ?? "");
  if (!(file instanceof File)) return NextResponse.json({ error: "Select a document to upload." }, { status: 400 });
  if (!courseId || !documentTypes.has(documentType)) return NextResponse.json({ error: "Invalid course or document category." }, { status: 400 });
  try {
    await validateAcademicFile(file);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid file." }, { status: 400 });
  }

  const { data: enrollment, error: enrollmentError } = await supabase.from("student_courses")
    .select("id").eq("student_id", user.id).eq("course_id", courseId).maybeSingle();
  if (enrollmentError || !enrollment) return NextResponse.json({ error: "You are not registered for this course." }, { status: 403 });

  const path = `${user.id}/${courseId}/${crypto.randomUUID()}-${safeStorageName(file.name)}`;
  const { error: uploadError } = await supabase.storage.from("academic-documents")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) return NextResponse.json({ error: `Upload failed: ${uploadError.message}` }, { status: 400 });

  const { data: document, error: insertError } = await supabase.from("documents").insert({
    course_id: courseId,
    filename: file.name,
    file_url: path,
    mime_type: file.type,
    document_type: documentType,
    processing_status: "uploaded",
    uploaded_by: user.id,
  }).select("id,filename,document_type,processing_status,created_at").single();
  if (insertError) {
    await supabase.storage.from("academic-documents").remove([path]);
    return NextResponse.json({ error: `Could not save document metadata: ${insertError.message}` }, { status: 500 });
  }

  return NextResponse.json({ document }, { status: 201 });
}
