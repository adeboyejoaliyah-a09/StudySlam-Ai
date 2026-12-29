# StudySlam AI

StudySlam AI is a Next.js and Supabase study platform with student onboarding, course workspaces, document processing, grounded AI assistance, practice exams, grading, results, and admin tools.

## Setup

1. Copy `.env.example` to `.env.local` and set the Supabase project URL, publishable key, server-only `SUPABASE_SECRET_KEY`, and `AI_API_KEY`. The Gemini model defaults to `gemini-3.5-flash-lite`.
2. The original schema must already be applied. Apply the additive migration in `supabase/migrations/202612290001_student_workspaces.sql` using the Supabase Dashboard SQL Editor before using onboarding or course workspaces. This migration adds the student workflow tables, security policies, and image MIME types for the private `academic-documents` bucket.
3. Install dependencies and run the app:

   ```sh
   npm install
   npm run dev
   ```

Never expose `SUPABASE_SECRET_KEY` or `AI_API_KEY` through a `NEXT_PUBLIC_` variable. For production, configure them as server-side environment variables in the hosting provider.

New signups receive the student role. To grant administrator access, update the intended user's `profiles.role` to `admin` through a trusted Supabase admin workflow; do not allow users to assign their own role.

## Validation

```sh
npm run typecheck
npm test
npm run lint
npm run build
```
