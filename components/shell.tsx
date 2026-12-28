import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions";
import { getDb } from "@/lib/db";
import { listConversations } from "@/lib/messages";
import { requireStudent } from "@/lib/session";

export async function Shell({ children }: { children: ReactNode }) {
  const me = await requireStudent();
  const unread = (await listConversations(await getDb(), me.id)).reduce((n, c) => n + c.unread, 0);
  return (
    <>
      <header className="topbar">
        <Link href="/dashboard" className="brand">Student Classroom</Link>
        <nav>
          <Link href="/dashboard">Classes</Link>
          <Link href="/messages">
            Messages{unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread}</span>}
          </Link>
          <form action={signOutAction}><button className="linkish">Sign out</button></form>
        </nav>
      </header>
      <main className="page">{children}</main>
    </>
  );
}

export function IdCard({ name, no }: { name: string; no: string }) {
  return (
    <section className="idcard" aria-label="Your student ID">
      <p className="idcard-head">Student ID</p>
      <p className="idcard-no" data-testid="student-no">{no}</p>
      <p className="idcard-name">{name}</p>
    </section>
  );
}
