import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <strong className="text-xl">Variance<span className="text-indigo-600">Read</span></strong>
        <div className="flex gap-3">
          <Link className="rounded-lg px-4 py-2 text-sm font-semibold" href="/login">Sign in</Link>
          <Link className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white" href="/signup">Create account</Link>
        </div>
      </nav>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 md:grid-cols-2">
        <div>
          <p className="mb-4 text-sm font-bold uppercase tracking-widest text-indigo-600">Academic assessment, reimagined</p>
          <h1 className="text-5xl font-bold leading-tight">Practise smarter. Perform better.</h1>
          <p className="mt-5 max-w-xl text-lg text-slate-600">Turn lecture notes and past questions into focused examinations, instant feedback and measurable improvement.</p>
          <div className="mt-8 flex gap-3">
            <Link className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white" href="/signup">Start learning</Link>
            <Link className="rounded-xl border border-slate-200 bg-white px-5 py-3 font-semibold" href="/login">I have an account</Link>
          </div>
        </div>
        <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-xl shadow-indigo-100/50">
          <div className="mb-5 flex items-center justify-between"><b>Performance overview</b><span className="text-sm text-emerald-600">+14% this month</span></div>
          {[["Course mastery", 78], ["Practice accuracy", 64], ["Revision progress", 88]].map(([label, value]) => (
            <div className="mb-5" key={String(label)}>
              <div className="mb-2 flex justify-between text-sm"><span>{label}</span><b>{value}%</b></div>
              <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-500" style={{ width: `${value}%` }} /></div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
