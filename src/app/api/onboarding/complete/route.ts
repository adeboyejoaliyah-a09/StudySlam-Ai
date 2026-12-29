import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const requestSchema = z.object({
  school: z.string().trim().min(2).max(200),
  faculty: z.string().trim().min(2).max(200),
  department: z.string().trim().min(2).max(200),
  academicLevel: z.string().trim().min(1).max(50),
  registrationDocumentId: z.string().uuid(),
  courses: z.array(z.object({
    course_code: z.string().trim().min(2).max(30),
    course_title: z.string().trim().min(2).max(200),
  })).min(1).max(100),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Please review all onboarding fields.", details: parsed.error.flatten() }, { status: 400 });

  const codes = parsed.data.courses.map((course) => course.course_code.trim().toUpperCase());
  if (new Set(codes).size !== codes.length) {
    return NextResponse.json({ error: "Remove duplicate course codes before continuing." }, { status: 400 });
  }

  const { data: registration } = await supabase.from("registration_documents")
    .select("id,processing_status").eq("id", parsed.data.registrationDocumentId).eq("student_id", user.id).single();
  if (!registration || !["completed", "failed"].includes(registration.processing_status)) {
    return NextResponse.json({ error: "Wait for registration document processing to finish before continuing." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { error: upsertError } = await admin.from("courses").upsert(
      parsed.data.courses.map((course) => ({
        course_code: course.course_code.trim().toUpperCase(),
        course_title: course.course_title.trim(),
      })),
      { onConflict: "course_code", ignoreDuplicates: true },
    );
    if (upsertError) throw new Error(upsertError.message);

    const { data: courses, error: coursesError } = await admin.from("courses")
      .select("id,course_code").in("course_code", codes);
    if (coursesError || !courses || courses.length !== codes.length) {
      throw new Error(coursesError?.message ?? "Could not resolve every selected course.");
    }

    const { data: currentEnrollments, error: existingEnrollmentsError } = await supabase
      .from("student_courses").select("course_id").eq("student_id", user.id);
    if (existingEnrollmentsError) throw new Error(existingEnrollmentsError.message);
    const currentIds = new Set((currentEnrollments ?? []).map((row) => row.course_id));
    const enrollmentsToAdd = courses.filter((course) => !currentIds.has(course.id));
    const { error: enrollmentError } = enrollmentsToAdd.length
      ? await supabase.from("student_courses").insert(
        enrollmentsToAdd.map((course) => ({
        student_id: user.id,
        course_id: course.id,
        registration_document_id: registration.id,
        })),
      )
      : { error: null };
    if (enrollmentError) throw new Error(enrollmentError.message);

    const { error: profileError } = await supabase.from("profiles").update({
      school: parsed.data.school,
      faculty: parsed.data.faculty,
      department: parsed.data.department,
      academic_level: parsed.data.academicLevel,
      onboarding_completed: true,
    }).eq("id", user.id);
    if (profileError) throw new Error(profileError.message);

    const { error: documentError } = await supabase.from("registration_documents")
      .update({ extracted_courses: parsed.data.courses })
      .eq("id", registration.id);
    if (documentError) throw new Error(documentError.message);

    return NextResponse.json({ success: true, courseCount: courses.length });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Could not save onboarding.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
