import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions";
import type { Role } from "@/lib/accounts";
import { ENTRANCES } from "@/lib/roles";
import { getDb } from "@/lib/db";
import { listConversations } from "@/lib/messages";
import { requireStudent } from "@/lib/session";
import { Presence } from "./live";
import { NavLink } from "./nav";

/** The site's crest: a shield with an open book. */
export function Crest() {
  return (
    <svg className="crest" viewBox="0 0 40 46" aria-hidden="true">
      <path d="M20 1 38 6v18c0 11-8 17-18 21C10 41 2 35 2 24V6z" fill="#fff" />
      <path d="M20 4 35 8v16c0 9-6.500 14-15 17.500C11.500 38 5 33 5 24V8z" fill="#1d3f8f" />
      <path d="M20 4 35 8v4L20 8 5 12V8z" fill="#f5c542" />
      <path d="M19 19c-3-2-6-2.500-10-2.500v12c4 0 7 .5 10 2.500zM21 19c3-2 6-2.500 10-2.500v12c-4 0-7 .5-10 2.500z" fill="#fff" />
    </svg>
  );
}

/** The frame around pages for people who haven't signed in. */
export function Site({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="topbar"><Link href="/" className="brand"><Crest /><span>Student Classroom</span></Link></header>
      {children}
    </>
  );
}

export async function Shell({ children }: { children: ReactNode }) {
  const me = await requireStudent();
  const chats = me.role !== "admin";
  // The super admin's page must open even when the messages are what is broken.
  const unread = !chats ? 0 : (await listConversations(await getDb(), me.id)).reduce((n, c) => n + c.unread, 0);
  return (
    <>
      <header className="topbar">
        <Link href={`/${me.role}/dashboard`} className="brand"><Crest /><span>{me.school ?? "Student Classroom"}{me.role !== "student" && <span className="mark">{ENTRANCES[me.role].noun}</span>}</span></Link>
        <nav>
          {chats && (
            <>
              <NavLink href={`/${me.role}/dashboard`} also={`/${me.role}/classes`}>{me.role === "principal" ? "School" : "Classes"}</NavLink>
              <NavLink href={`/${me.role}/messages`}>
                Messages{unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread}</span>}
              </NavLink>
              <NavLink href={`/${me.role}/contact`}>{me.role === "principal" ? "Teachers" : "Contact staff"}</NavLink>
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

/** `about` is what they study. */
export function IdCard({ name, no, role = "student", about }: { name: string; no: string; role?: Role; about?: string }) {
  const { noun } = ENTRANCES[role];
  const label = `${noun[0].toUpperCase()}${noun.slice(1)} ID`;
  return (
    <section className="idcard" aria-label={label}>
      <p className="idcard-head">{label}</p>
      <p className="idcard-no" data-testid="student-no">{no}</p>
      <p className="idcard-name">{name}</p>
      {about && <p className="idcard-about">{about}</p>}
    </section>
  );
}
