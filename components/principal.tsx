import { superviseAction } from "@/app/actions";
import type { Student } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { LIST_LIMIT, overview, type Person } from "@/lib/supervising";
import { ButtonForm } from "./forms";
import { IdCard, Shell } from "./shell";

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;
const day = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });

function People({ people, kind }: { people: Person[]; kind: "teacher" | "student" }) {
  return (
    <ul className="rows">
      {people.map((p) => (
        <li key={p.id} aria-label={p.name}>
          <div>
            <h3>{p.name}</h3>
            <p>{p.classes.join(", ") || (kind === "teacher" ? "No classes created" : "Not in a class")}</p>
            <p className="note">{p.student_no} · Since {day.format(p.joined)}</p>
          </div>
          <ButtonForm action={superviseAction} className="button quiet danger" hidden={{ change: "delete-account", id: p.id }}
            confirm={
              `Permanently delete ${p.name} (${p.student_no})? ` +
              (kind === "teacher" ? `Their classes (${p.classes.length}) and those classes' groups and chats are deleted too. ` : "") +
              "Every message they sent is deleted. This can't be undone."
            }>
            Delete {kind}
          </ButtonForm>
        </li>
      ))}
    </ul>
  );
}

export async function PrincipalDashboard({ me, search }: { me: Student; search: string }) {
  const { totals, teachers, students, classes } = await overview(await getDb(), me.id, search);
  const none = <p className="empty">{search ? "Nothing matches your search." : "None yet."}</p>;
  const more = (shown: number) =>
    shown === LIST_LIMIT && <p className="note">Showing the first {LIST_LIMIT}. Search to find others.</p>;
  return (
    <Shell>
      <div className="dash">
        <section>
          <h1>Whole school</h1>
          <h2 id="teachers">Teachers ({totals.teachers})</h2>
          {teachers.length ? <People people={teachers} kind="teacher" /> : none}
          {more(teachers.length)}
          <h2 id="students">Students ({totals.students})</h2>
          {students.length ? <People people={students} kind="student" /> : none}
          {more(students.length)}
          <h2 id="classes">Classes ({totals.classes})</h2>
          {classes.length === 0 && none}
          <ul className="rows">
            {classes.map((c) => (
              <li key={c.id} aria-label={c.name}>
                <div>
                  <h3>{c.name}</h3>
                  <p>{c.teacher} · Code {c.code}</p>
                  {c.students.length === 0 ? <p className="note">No students</p> : (
                    <details>
                      <summary>{count(c.students.length, "student")}</summary>
                      <p>{c.students.join(", ")}</p>
                    </details>
                  )}
                </div>
                <ButtonForm action={superviseAction} className="button quiet danger" hidden={{ change: "delete-class", id: c.id }}
                  confirm={`Permanently delete ${c.name} by ${c.teacher}, with its groups and chats? Its teacher and students keep their accounts. This can't be undone.`}>
                  Delete class
                </ButtonForm>
              </li>
            ))}
          </ul>
          {more(classes.length)}
        </section>
        <aside>
          <IdCard name={me.name} no={me.student_no} role="principal" />
          <form className="panel field-form" action="/dashboard" role="search">
            <div className="field">
              <label htmlFor="q">Search names, IDs or codes</label>
              <input id="q" name="q" type="search" defaultValue={search} maxLength={60} />
            </div>
            <button className="button">Search</button>
          </form>
          <nav className="panel jump" aria-label="Lists">
            <a href="#teachers">Teachers</a>
            <a href="#students">Students</a>
            <a href="#classes">Classes</a>
          </nav>
        </aside>
      </div>
    </Shell>
  );
}
