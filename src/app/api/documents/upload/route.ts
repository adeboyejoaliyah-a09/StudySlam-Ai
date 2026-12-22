import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
  if (!(file instanceof File)) return NextResponse.json({ error: "A PDF file is required" }, { status: 400 });
  if (file.type !== "application/pdf") return NextResponse.json({ error: "Only PDF files are accepted" }, { status: 400 });
  if (file.size > 25 * 1024 * 1024) return NextResponse.json({ error: "PDF exceeds 25 MB" }, { status: 400 });
  if (!courseId) return NextResponse.json({ error: "Course is required" }, { status: 400 });

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const objectPath = `${courseId}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await supabase.storage.from("academic-documents").upload(objectPath, file, {
    contentType: "application/pdf",
    upsert: false,
  });
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 400 });

  const { data, error } = await supabase.from("documents").insert({
    course_id: courseId,
    reading_session_id: readingSessionId || null,
    filename: file.name,
    file_url: objectPath,
    document_type: documentType,
    processing_status: "uploaded",
    uploaded_by: user.id,
  }).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ id: data.id, filename: file.name });
}
