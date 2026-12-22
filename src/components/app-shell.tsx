import Link from "next/link";

type AppShellProps = {
  role: "student" | "admin";
  name: string;
  children: React.ReactNode;
};

export function AppShell({ role, name, children }: AppShellProps) {
  const links = role === "admin"
    ? [
        ["/admin", "Overview"], ["/admin/courses", "Courses"],
        ["/admin/documents", "Documents"], ["/admin/questions", "Question bank"],
        ["/admin/examinations", "Examinations"], ["/admin/results", "Results"],
      ]
    : [
        ["/student", "Overview"], ["/student/courses", "Courses"],
        ["/student/examinations", "Examinations"], ["/student/results", "Results"],
        ["/student/leaderboard", "Leaderboard"], ["/student/profile", "Profile"],
      ];

  return (
    <div className="flex min-h-screen">
      <aside className="fixed hidden h-screen w-64 flex-col border-r border-slate-200 bg-white p-5 md:flex">
        <Link className="text-lg font-bold" href={role === "admin" ? "/admin" : "/student"}>Variance<span className="text-indigo-600">Read</span></Link>
        <nav className="mt-8 space-y-1">
          {links.map(([href, label]) => <Link className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700" href={href} key={href}>{label}</Link>)}
        </nav>
        <div className="mt-auto rounded-xl bg-slate-50 p-3 text-sm"><b>{name}</b><div className="mt-1 capitalize text-slate-500">{role}</div></div>
      </aside>
      <main className="w-full md:ml-64">{children}</main>
    </div>
  );
}
