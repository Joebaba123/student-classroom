import type { Metadata } from "next";
import Link from "next/link";
import { joinClassAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";
import { IdCard, Shell } from "@/components/shell";
import { PrincipalDashboard } from "@/components/principal";
import { TeacherDashboard } from "@/components/teacher";
import { listClasses } from "@/lib/classes";
import { getDb } from "@/lib/db";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "My classes" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const me = await requireStudent();
  if (me.role === "principal") {
    const { q } = await searchParams;
    return <PrincipalDashboard me={me} search={typeof q === "string" ? q.slice(0, 60) : ""} />;
  }
  if (me.role === "teacher") return <TeacherDashboard me={me} />;
  const classes = await listClasses(await getDb(), me.id);
  return (
    <Shell>
      <div className="dash">
        <section>
          <h1>My classes</h1>
          {classes.length === 0 ? (
            <p className="empty">No classes yet. Enter a class code to join your first one.</p>
          ) : (
            <ul className="cards">
              {classes.map((c) => (
                <li key={c.id} className={`card tab-${c.id % 4}`}>
                  <h2><Link href={`/classes/${c.id}`}>{c.name}</Link></h2>
                  <p>{c.teacher}</p>
                  <p>{c.schedule}</p>
                  <p className="card-foot">
                    {c.group_name ?? "No group yet"} · {c.classmates} {c.classmates === 1 ? "classmate" : "classmates"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside>
          <IdCard name={me.name} no={me.student_no} />
          <div className="panel">
            <FieldForm action={joinClassAction} name="code" label="Class code" submit="Join class"
              hint="Your teacher gives you this code." inputProps={{ maxLength: 20, placeholder: "ABCD-123", className: "code" }} />
          </div>
        </aside>
      </div>
    </Shell>
  );
}
