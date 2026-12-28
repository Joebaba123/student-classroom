import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions";
import type { Role } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { listConversations } from "@/lib/messages";
import { requireStudent } from "@/lib/session";

export async function Shell({ children }: { children: ReactNode }) {
  const me = await requireStudent();
  const unread = (await listConversations(await getDb(), me.id)).reduce((n, c) => n + c.unread, 0);
  return (
    <>
      <header className="topbar">
        <Link href="/dashboard" className="brand">Student Classroom{me.role !== "student" && <span className="mark">{me.role === "teacher" ? "Teacher" : "Principal"}</span>}</Link>
        <nav>
          {me.role !== "principal" && (
            <>
              <Link href="/dashboard">Classes</Link>
              <Link href="/messages">
                Messages{unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread}</span>}
              </Link>
            </>
          )}
          <form action={signOutAction}><button className="linkish">Sign out</button></form>
        </nav>
      </header>
      <main className="page">{children}</main>
    </>
  );
}

export function IdCard({ name, no, role = "student" }: { name: string; no: string; role?: Role }) {
  const label = `${role[0].toUpperCase()}${role.slice(1)} ID`;
  return (
    <section className="idcard" aria-label={label}>
      <p className="idcard-head">{label}</p>
      <p className="idcard-no" data-testid="student-no">{no}</p>
      <p className="idcard-name">{name}</p>
    </section>
  );
}
