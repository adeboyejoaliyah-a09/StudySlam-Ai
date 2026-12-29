import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractRegisteredCourses } from "@/lib/ai/provider";
import { safeStorageName, validateAcademicFile } from "@/lib/files";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Upload a registration document." }, { status: 400 });
  try {
    await validateAcademicFile(file);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid file." }, { status: 400 });
  }

  const storagePath = `${user.id}/registration/${crypto.randomUUID()}-${safeStorageName(file.name)}`;
  const { error: uploadError } = await supabase.storage
    .from("academic-documents")
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (uploadError) return NextResponse.json({ error: `File upload failed: ${uploadError.message}` }, { status: 400 });

  const { data: saved, error: saveError } = await supabase
    .from("registration_documents")
    .insert({
      student_id: user.id,
      filename: file.name,
      storage_path: storagePath,
      mime_type: file.type,
      processing_status: "processing",
    })
    .select("id")
    .single();
  if (saveError) {
    await supabase.storage.from("academic-documents").remove([storagePath]);
    return NextResponse.json({ error: `Could not save document metadata: ${saveError.message}` }, { status: 500 });
  }

  try {
    const courses = await extractRegisteredCourses(file);
    const { error } = await supabase.from("registration_documents")
      .update({ extracted_courses: courses, processing_status: "completed", processing_error: null })
      .eq("id", saved.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ documentId: saved.id, filename: file.name, courses });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Course extraction failed.";
    await supabase.from("registration_documents")
      .update({ processing_status: "failed", processing_error: message })
      .eq("id", saved.id);
    return NextResponse.json({ documentId: saved.id, error: message }, { status: 502 });
  }
}
