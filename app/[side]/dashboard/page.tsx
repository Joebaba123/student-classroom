import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { joinClassAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";
import { IdCard } from "@/components/idcard";
import { Part, Sections } from "@/components/sections";
import { Shell } from "@/components/shell";
import { AdminDashboard } from "@/components/admin";
import { SchoolDashboard } from "@/components/principal";
import { TeacherDashboard } from "@/components/teacher";
import { listClasses } from "@/lib/classes";
import { getDb } from "@/lib/db";
import { studies } from "@/lib/levels";
import { toId } from "@/lib/params";
import { supervisedSchool } from "@/lib/schools";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireStudent();
  if (me.role === "principal" || me.role === "admin") {
    const { q, school: chosen } = await searchParams;
    const search = typeof q === "string" ? q.slice(0, 60) : "";
    if (me.role === "admin" && !chosen) return <AdminDashboard me={me} search={search} />;
    const school = await supervisedSchool(await getDb(), me.id, me.school_id ?? toId(chosen));
    if (!school) notFound();
    return <SchoolDashboard me={me} school={school} search={search} />;
  }
  if (me.role === "teacher") return <TeacherDashboard me={me} />;
  const classes = await listClasses(await getDb(), me.id);
  return (
    <Shell>
      <Sections items={[{ id: "classes", label: "My classes" }, { id: "join", label: "Join a class" }, { id: "id", label: "My ID" }]}>
        <section><Part of="classes">
          <h1>My classes</h1>
          {classes.length === 0 ? (
            <p className="empty">No classes yet. Enter a class code to join your first one.</p>
          ) : (
            <ul className="cards">
              {classes.map((c) => (
                <li key={c.id} className={`card tab-${c.id % 4}`}>
                  <h2><Link href={`/${me.role}/classes/${c.id}`}>{c.name}</Link></h2>
                  <p>{c.teacher}</p>
                  <p>{c.schedule}</p>
                  <p className="card-foot">
                    {c.group_name ?? "No group yet"} · {c.classmates} {c.classmates === 1 ? "classmate" : "classmates"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Part></section>
        <aside>
          <Part of="id">
          <IdCard school={me.school} name={me.name} no={me.student_no} about={studies(me)} />
          {me.last_name ? <p><Link href="/student/details">Change my year or course</Link></p> : (
            <div className="panel codebox">
              <h2>Complete your details</h2>
              <p className="note">Add your full name, year and course, so your teachers know who is writing.</p>
              <Link href="/student/details" className="button">Add my details</Link>
            </div>
          )}
          </Part>
          <Part of={classes.length ? "join" : "classes join"}><div className="panel">
            <FieldForm action={joinClassAction} name="code" label="Class code" submit="Join class"
              hint="Your teacher gives you this code." inputProps={{ maxLength: 20, placeholder: "ABCD-123", className: "code" }} />
          </div></Part>
        </aside>
      </Sections>
    </Shell>
  );
}
