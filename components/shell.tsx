import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions";
import { studies } from "@/lib/levels";
import { ENTRANCES } from "@/lib/roles";
import { getDb } from "@/lib/db";
import { unreadSummary } from "@/lib/messages";
import type { Section } from "@/lib/sections";
import { requireStudent } from "@/lib/session";
import { Presence } from "./live";
import { NavLink } from "./nav";
import { MessagesLink } from "./notifications";
import { Menu, SectionLinks } from "./sections";

/** The site's crest: a shield with an open book. */
export function Crest() {
  return (
    <svg className="crest" viewBox="0 0 40 46" aria-hidden="true">
      <path d="M20 1 38 6v18c0 11-8 17-18 21C10 41 2 35 2 24V6z" fill="#fff" />
      <path d="M20 4 35 8v16c0 9-6.5 14-15 17.5C11.500 38 5 33 5 24V8z" fill="#1b3a6b" />
      <path d="M20 4 35 8v4L20 8 5 12V8z" fill="#e3ab2e" />
      <path d="M19 19c-3-2-6-2.5-10-2.5v12c4 0 7 .5 10 2.5zM21 19c3-2 6-2.5 10-2.5v12c-4 0-7 .5-10 2.5z" fill="#fff" />
    </svg>
  );
}

/** The frame around pages for people who haven't signed in. */
export function Site({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <header className="masthead">
        <Link href="/" className="brand"><Crest /><span>Student Classroom</span></Link>
        <Link href="/schools">School list</Link>
      </header>
      {children}
      <footer><p>Student Classroom</p><p>Test version. Every school and person here is made up.</p></footer>
    </div>
  );
}

/** The frame around signed-in pages. `sections` go in the sidebar, and in the menu on a phone. `wide` uses the whole width, for the messenger. */
export async function Shell({ children, wide, sections }: { children: ReactNode; wide?: boolean; sections?: Section[] }) {
  const me = await requireStudent();
  // The super admin's page must open even when the messages are what is broken.
  const unread = me.role === "admin" ? undefined : await unreadSummary(await getDb(), me.id);
  const about = studies(me);
  const who = (
    <>
      <p><strong>{me.name}</strong></p>
      <p>{about || ENTRANCES[me.role].noun}</p>
      <p className="keep"><Link href={`/${me.role}/security`}>Password and security</Link></p>
      <form action={signOutAction}><button>Sign out</button></form>
    </>
  );
  return (
    <div className="app">
      <header className="sidebar">
        <Link href={`/${me.role}/dashboard`} className="brand"><Crest /><span>{me.school ?? "Student Classroom"}</span></Link>
        <nav>
          <NavLink href={`/${me.role}/dashboard`} also={`/${me.role}/classes`}>
            {me.role === "admin" ? "All schools" : me.role === "principal" ? "My school" : "Classes"}
          </NavLink>
          <div className="side-sections"><SectionLinks side={me.role} items={sections} /></div>
          {unread && (
            <>
              <MessagesLink side={me.role} initial={unread} />
              <NavLink href={`/${me.role}/contact`}>{me.role === "principal" ? "Contact teachers" : "Contact staff"}</NavLink>
            </>
          )}
          {me.role === "student" && <NavLink href="/student/details">My details</NavLink>}
        </nav>
        <div className="whoami">{who}</div>
        <Menu side={me.role} items={sections}><div className="menu-who">{who}</div></Menu>
      </header>
      <main className={wide ? "page wide" : "page"}>{children}</main>
      <Presence side={me.role} />
    </div>
  );
}
