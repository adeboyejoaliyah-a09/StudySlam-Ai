import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeStorageName, validateAcademicFile } from "@/lib/files";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") return NextResponse.json({ error: "Administrator access required" }, { status: 403 });

  const form = await request.formData();
  const file = form.get("file");
  const courseId = String(form.get("courseId") ?? "");
  const readingSessionId = String(form.get("readingSessionId") ?? "");
  const documentType = String(form.get("documentType") ?? "lecture_notes");
  if (!(file instanceof File)) return NextResponse.json({ error: "A PDF, JPG, or PNG file is required" }, { status: 400 });
  try {
    await validateAcademicFile(file);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid file." }, { status: 400 });
  }
  if (!courseId) return NextResponse.json({ error: "Course is required" }, { status: 400 });
  if (readingSessionId) {
    const { data: session, error: sessionError } = await supabase.from("reading_sessions")
      .select("id").eq("id", readingSessionId).eq("course_id", courseId).maybeSingle();
    if (sessionError || !session) return NextResponse.json({ error: "Reading session does not belong to this course." }, { status: 400 });
  }

  const objectPath = `${user.id}/${courseId}/${crypto.randomUUID()}-${safeStorageName(file.name)}`;
  const { error: uploadError } = await supabase.storage.from("academic-documents").upload(objectPath, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 400 });

  const { data, error } = await supabase.from("documents").insert({
    course_id: courseId,
    reading_session_id: readingSessionId || null,
    filename: file.name,
    file_url: objectPath,
    document_type: documentType,
    mime_type: file.type,
    processing_status: "uploaded",
    uploaded_by: user.id,
  }).select("id").single();
  if (error) {
    await supabase.storage.from("academic-documents").remove([objectPath]);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ id: data.id, filename: file.name });
}
