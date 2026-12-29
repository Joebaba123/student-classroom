import Link from "next/link";
import type { ReactNode } from "react";
import { LEVELS, type Level, type Program } from "@/lib/levels";
import type { School } from "@/lib/schools";
import { Site } from "./shell";

/** A step on the way to a school, with links back to the earlier ones. */
export function Step({ title, trail, children }: { title: string; trail: { href: string; label: string }[]; children: ReactNode }) {
  return (
    <Site>
      <main className="finder">
        <nav className="trail" aria-label="Your choices">
          <Link href="/">Start</Link>
          {trail.map((t) => <Link key={t.href} href={t.href}>{t.label}</Link>)}
        </nav>
        <h1>{title}</h1>
        {children}
        <p className="note"><Link href="/schools">Can&apos;t find it? See all schools</Link></p>
      </main>
    </Site>
  );
}

export function Courses({ level, courses }: { level: Level; courses: (Program & { schools: number })[] }) {
  const fields = [...new Set(courses.map((c) => c.field))];
  if (!courses.length) return <p className="empty">No school has listed a {LEVELS[level].thing} yet.</p>;
  return fields.map((field) => (
    <section key={field} className="field-group" aria-label={field}>
      <h2>{field}</h2>
      <ul className="ledger">
        {courses.filter((c) => c.field === field).map((c) => (
          <li key={c.id}>
            <Link href={`/find/${level}/${c.slug}`}>{c.short}</Link>
            {c.name !== c.short && <p>{c.name}</p>}
            <p className="count">{c.schools} {c.schools === 1 ? "school" : "schools"}</p>
          </li>
        ))}
      </ul>
    </section>
  ));
}

export function Schools({ schools, course }: { schools: School[]; course: string }) {
  if (!schools.length) return <p className="empty">No school offers this yet.</p>;
  return (
    <ul className="ledger" aria-label="Schools">
      {schools.map((s) => <li key={s.id}><Link href={`/s/${s.slug}?course=${course}`}>{s.name}</Link></li>)}
    </ul>
  );
}
