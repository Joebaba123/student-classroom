import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions";
import type { Role } from "@/lib/accounts";
import { ENTRANCES } from "@/lib/roles";
import { getDb } from "@/lib/db";
import { listConversations } from "@/lib/messages";
import { requireStudent } from "@/lib/session";
import { Presence } from "./live";

export async function Shell({ children }: { children: ReactNode }) {
  const me = await requireStudent();
  const chats = me.role === "student" || me.role === "teacher";
  // The super admin's page must open even when the messages are what is broken.
  const unread = !chats ? 0 : (await listConversations(await getDb(), me.id)).reduce((n, c) => n + c.unread, 0);
  return (
    <>
      <header className="topbar">
        <Link href={`/${me.role}/dashboard`} className="brand">{me.school ?? "Student Classroom"}{me.role !== "student" && <span className="mark">{ENTRANCES[me.role].noun}</span>}</Link>
        <nav>
          {chats && (
            <>
              <Link href={`/${me.role}/dashboard`}>Classes</Link>
              <Link href={`/${me.role}/messages`}>
                Messages{unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread}</span>}
              </Link>
            </>
          )}
          <form action={signOutAction}><button className="linkish">Sign out</button></form>
        </nav>
      </header>
      <main className="page">{children}</main>
      <Presence side={me.role} />
    </>
  );
}

export function IdCard({ name, no, role = "student" }: { name: string; no: string; role?: Role }) {
  const { noun } = ENTRANCES[role];
  const label = `${noun[0].toUpperCase()}${noun.slice(1)} ID`;
  return (
    <section className="idcard" aria-label={label}>
      <p className="idcard-head">{label}</p>
      <p className="idcard-no" data-testid="student-no">{no}</p>
      <p className="idcard-name">{name}</p>
    </section>
  );
}
