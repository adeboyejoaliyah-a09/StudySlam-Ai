import Link from "next/link";
import { LogoutButton } from "@/components/logout-button";

type AppShellProps = {
  role: "student" | "admin";
  name: string;
  children: React.ReactNode;
};

export function AppShell({ role, name, children }: AppShellProps) {
  const links = role === "admin"
    ? [
        ["/admin", "Overview"], ["/admin/students", "Students"],
        ["/admin/courses", "Courses"], ["/admin/documents", "Documents"],
        ["/admin/generate", "Generate questions"], ["/admin/questions", "Question bank"],
        ["/admin/examinations", "Examinations"], ["/admin/results", "Results"],
        ["/admin/analytics", "Analytics"],
      ]
    : [
      ["/student", "Overview"], ["/student/courses", "My courses"],
        ["/student/examinations", "Examinations"], ["/student/results", "Results"],
        ["/student/leaderboard", "Leaderboard"], ["/student/profile", "Profile"],
      ];

  return (
    <div className="flex min-h-screen">
      <aside className="fixed hidden h-screen w-64 flex-col border-r border-slate-200 bg-white p-5 md:flex">
        <Link className="text-lg font-bold" href={role === "admin" ? "/admin" : "/student"}>StudySlam <span className="text-indigo-600">AI</span></Link>
        <nav className="mt-8 space-y-1">
          {links.map(([href, label]) => <Link className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700" href={href} key={href}>{label}</Link>)}
        </nav>
        <div className="mt-auto rounded-xl bg-slate-50 p-3 text-sm"><b>{name}</b><div className="mt-1 capitalize text-slate-500">{role}</div><LogoutButton /></div>
      </aside>
      <main className="w-full md:ml-64">
        <div className="border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="flex items-center justify-between">
            <Link className="font-bold" href={role === "admin" ? "/admin" : "/student"}>StudySlam <span className="text-indigo-600">AI</span></Link>
            <LogoutButton />
          </div>
          <nav className="mt-3 flex flex-wrap gap-2">
            {links.map(([href, label]) => <Link className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700" href={href} key={href}>{label}</Link>)}
          </nav>
        </div>
        {children}
      </main>
    </div>
  );
}
