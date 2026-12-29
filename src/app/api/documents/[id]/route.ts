import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function DELETE(_request: Request, context: RouteContext<"/api/documents/[id]">) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const { data: document, error } = await supabase.from("documents")
    .select("id,file_url,uploaded_by").eq("id", id).single();
  if (error || !document) return NextResponse.json({ error: "Document not found or access denied." }, { status: 404 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (document.uploaded_by !== user.id && profile?.role !== "admin") {
    return NextResponse.json({ error: "Only the uploader or an administrator can delete this document." }, { status: 403 });
  }
  const { error: storageError } = await supabase.storage.from("academic-documents").remove([document.file_url]);
  if (storageError) return NextResponse.json({ error: `Could not remove stored file: ${storageError.message}` }, { status: 500 });
  const { error: deleteError } = await supabase.from("documents").delete().eq("id", id);
  if (deleteError) return NextResponse.json({ error: `File removed but metadata cleanup failed: ${deleteError.message}` }, { status: 500 });
  return NextResponse.json({ success: true });
}
