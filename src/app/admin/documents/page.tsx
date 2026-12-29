import { AppShell } from "@/components/app-shell";
import { AdminDocuments } from "@/components/admin-documents";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AdminDocumentsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("full_name,role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/student");
  return <AppShell role="admin" name={profile.full_name}><AdminDocuments /></AppShell>;
}
