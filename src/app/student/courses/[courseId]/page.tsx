import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CourseWorkspace } from "@/components/course-workspace";
import { createClient } from "@/lib/supabase/server";

export default async function CourseWorkspacePage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles")
    .select("full_name,role,onboarding_completed").eq("id", user.id).single();
  if (profile?.role === "admin") redirect("/admin");
  if (!profile?.onboarding_completed) redirect("/onboarding");

  const { data: enrollment } = await supabase.from("student_courses").select("id")
    .eq("student_id", user.id).eq("course_id", courseId).maybeSingle();
  if (!enrollment) notFound();

  const [{ data: course }, { data: documents }, { data: examinations }, { data: topics }, { data: messages }] = await Promise.all([
    supabase.from("courses").select("id,course_code,course_title").eq("id", courseId).single(),
    supabase.from("documents").select("id,filename,document_type,processing_status,processing_error,created_at,uploaded_by").eq("course_id", courseId).order("created_at", { ascending: false }),
    supabase.from("examinations").select("id,title,duration_minutes").eq("course_id", courseId).eq("status", "published").order("created_at", { ascending: false }),
    supabase.from("course_topics").select("topic_name").eq("course_id", courseId).order("topic_name"),
    supabase.from("course_assistant_messages").select("role,content,citations").eq("student_id", user.id).eq("course_id", courseId).order("created_at", { ascending: true }).limit(30),
  ]);
  if (!course) notFound();
  const documentIds = documents?.map((document) => document.id) ?? [];
  const { data: analyses, error: analysisError } = documentIds.length
    ? await supabase.from("document_analysis")
      .select("document_id,extracted_topics,important_concepts,analysis_summary,detected_questions")
      .in("document_id", documentIds)
    : { data: [], error: null };
  if (analysisError) throw new Error(`Could not load document analysis: ${analysisError.message}`);

  return (
    <AppShell role="student" name={profile.full_name}>
      <div className="p-5 md:p-10">
        <CourseWorkspace
          courseId={course.id}
          courseCode={course.course_code}
          courseTitle={course.course_title}
          documents={documents ?? []}
          analyses={Object.fromEntries((analyses ?? []).map((analysis) => [analysis.document_id, {
            topics: analysis.extracted_topics as string[],
            concepts: analysis.important_concepts as string[],
            summary: analysis.analysis_summary,
            questions: analysis.detected_questions as Array<{ question_text: string; question_type: string; topic: string | null }>,
          }]))}
          examinations={examinations ?? []}
          topics={topics?.map((topic) => topic.topic_name) ?? []}
          initialMessages={(messages ?? []).map((message) => ({
            role: message.role as "user" | "assistant",
            content: message.content,
            citations: Array.isArray(message.citations) ? message.citations as string[] : [],
          }))}
          studentId={user.id}
        />
      </div>
    </AppShell>
  );
}
