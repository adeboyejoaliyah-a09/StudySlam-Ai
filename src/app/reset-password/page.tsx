"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    const confirm = String(form.get("confirm"));
    if (password !== confirm) { setError("Passwords do not match."); setLoading(false); return; }
    const { error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) setError(updateError.message);
    else router.push("/login");
    setLoading(false);
  }
  return <main className="flex min-h-screen items-center justify-center p-5"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7"><h1 className="text-2xl font-bold">Choose a new password</h1><input name="password" type="password" minLength={8} required placeholder="New password" className="mt-6 w-full rounded-lg border border-slate-300 px-3 py-3" /><input name="confirm" type="password" minLength={8} required placeholder="Confirm password" className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-3" />{error && <p className="mt-4 text-sm text-red-700">{error}</p>}<button disabled={loading} className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white">Update password</button></form></main>;
}
