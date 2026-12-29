"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

type AuthFormProps = { mode: "login" | "signup" | "forgot" };

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");

    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      (!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
        !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    ) {
      setError("Supabase is not configured. Add the project URL and publishable or anon key.");
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setNotice("Check your email for a secure password reset link.");
      } else if (mode === "signup") {
        if (password !== confirmPassword) throw new Error("Passwords do not match.");
        const fullName = String(form.get("fullName") ?? "").trim();
        if (fullName.length < 2) throw new Error("Enter your full name.");
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (signUpError) throw signUpError;
        setNotice("Account created. Verify your email, then sign in.");
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        const { data: { user } } = await supabase.auth.getUser();
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user?.id)
          .single();
        router.push(profile?.role === "admin" ? "/admin" : "/student");
        router.refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  const title = mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Welcome back";

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/50">
        <Link href="/" className="text-lg font-bold">Variance<span className="text-indigo-600">Read</span></Link>
        <h1 className="mt-8 text-2xl font-bold">{title}</h1>
        {mode === "signup" && <label className="mt-6 block text-sm font-semibold">Full name<input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" name="fullName" required /></label>}
        <label className="mt-5 block text-sm font-semibold">Email<input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" name="email" type="email" required /></label>
        {mode !== "forgot" && <label className="mt-5 block text-sm font-semibold">Password<input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" name="password" type="password" minLength={8} required /></label>}
        {mode === "signup" && <label className="mt-5 block text-sm font-semibold">Confirm password<input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" name="confirmPassword" type="password" minLength={8} required /></label>}
        {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
        <button disabled={loading} className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-60">{loading ? "Please wait..." : mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Sign in"}</button>
        <div className="mt-5 flex justify-between text-sm">
          {mode === "login" ? <><Link className="text-indigo-600" href="/forgot-password">Forgot password?</Link><Link href="/signup">Create account</Link></> : <Link href="/login">Back to sign in</Link>}
        </div>
      </form>
    </main>
  );
}
