import { openChatAction, superviseAction } from "@/app/actions";
import type { Me } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { allPrograms, programsAt } from "@/lib/programs";
import { openInvites, type School } from "@/lib/schools";
import { HOME } from "@/lib/sections";
import { LIST_LIMIT, overview, type Person } from "@/lib/supervising";
import { listWaiting } from "@/lib/approvals";
import { Approvals, WaitingNotice } from "./approvals";
import { CodeMaker } from "./codes";
import { ButtonForm, FieldForm } from "./forms";
import { CopyButton } from "./live";
import { ProgramsForm } from "./programs-form";
import { IdCard } from "./idcard";
import { KeepSection, Part, Sections } from "./sections";
import { Shell } from "./shell";
import Link from "next/link";

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;
const day = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });

const time = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });

function People({ people, kind, message }: { people: Person[]; kind: "teacher" | "student" | "principal"; message: boolean }) {
  return (
    <ul className="rows">
      {people.map((p) => (
        <li key={p.id} aria-label={p.name}>
          <div>
            <h3>{p.name}</h3>
            {p.studies && <p>{p.studies}</p>}
            {kind !== "principal" && <p>{p.classes.join(", ") || (kind === "teacher" ? "No classes created" : "Not in a class")}</p>}
            <p className="note">{p.student_no} · Since {day.format(p.joined)}</p>
          </div>
          <div className="row">
          {message && <ButtonForm action={openChatAction} hidden={{ kind: "direct", id: p.id }}>Message</ButtonForm>}
          <ButtonForm action={superviseAction} className="button quiet danger" hidden={{ change: "delete-account", id: p.id }}
            confirm={
              `Permanently delete ${p.name} (${p.student_no})? ` +
              (kind === "teacher" ? `Their classes (${p.classes.length}) and those classes' groups and chats are deleted too. ` : "") +
              "Every message they sent is deleted. This can't be undone."
            }>
            Delete {kind}
          </ButtonForm>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Codes that haven't been used, and a button to make another. */
async function Codes({ me, school, role }: { me: Me; school: School; role: "teacher" | "principal" }) {
  const codes = await openInvites(await getDb(), me.id, school.id, role);
  return (
    <div className="panel codebox">
      <h2>{role === "teacher" ? "Teacher codes" : "Principal codes"}</h2>
      <p className="note">Each code lets one {role} get an ID, once. Give it only to them.</p>
      <CodeMaker roles={[role]} school={school.id} />
      {codes.length > 0 && <h3>Not used yet</h3>}
      <ul className="codes" aria-label={`Unused ${role} codes`}>
        {codes.map((c) => (
          <li key={c.id}>
            <strong className="code">{c.code}</strong>
            <CopyButton text={c.code}>Copy</CopyButton>
            <ButtonForm action={superviseAction} className="textlink" hidden={{ change: "cancel-code", id: c.id }}
              confirm={`Cancel the code ${c.code}? It stops working.`}>Cancel</ButtonForm>
            <span className="note">{c.label ? `For ${c.label} · ` : ""}Made {time.format(c.made)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One school, for its principal or the super admin. */
export async function SchoolDashboard({ me, school, search }: { me: Me; school: School; search: string }) {
  const admin = me.role === "admin";
  const db = await getDb();
  const [{ totals, principals, teachers, students, classes }, programs, offered, waiting] = await Promise.all([
    overview(db, me.id, school.id, search), allPrograms(db), programsAt(db, school.id), listWaiting(db, me.id, school.id),
  ]);
  const none = <p className="empty">{search ? "Nothing matches your search." : "None yet."}</p>;
  const more = (shown: number) =>
    shown === LIST_LIMIT && <p className="note">Showing the first {LIST_LIMIT}. Search to find others.</p>;
  const sections = admin
    ? [{ id: "principals", label: "Principals" }, ...HOME.principal.filter((s) => s.id !== "id"), { id: "settings", label: "Settings" }]
    : HOME.principal;
  return (
    <Shell sections={sections}>
      <Sections items={sections}>
        <section>
          <div className="heading">
          {admin && <p><Link href="/admin/dashboard">Back to all schools</Link></p>}
          <h1>{admin ? school.name : "Whole school"}</h1>
          <WaitingNotice n={waiting.length} href={`/${me.role}/dashboard?${admin ? `school=${school.id}&` : ""}view=approvals`} />
          </div>
          {admin && <Part of="principals"><h2>Principals</h2>{principals.length ? <People people={principals} kind="principal" message={false} /> : none}</Part>}
          <Part of="approvals"><Approvals me={me} people={waiting} /></Part>
          <Part of="teachers">
          <h2 id="teachers">Teachers ({totals.teachers})</h2>
          {teachers.length ? <People people={teachers} kind="teacher" message={!admin} /> : none}
          {more(teachers.length)}
          </Part>
          <Part of="students">
          <h2 id="students">Students ({totals.students})</h2>
          {students.length ? <People people={students} kind="student" message={!admin} /> : none}
          {more(students.length)}
          </Part>
          <Part of="classes">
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
          </Part>
        </section>
        <aside>
          {!admin && <Part of="id"><IdCard school={me.school} name={me.name} no={me.student_no} role="principal" photo={me.has_photo} /></Part>}
          <Part of="codes">
            {admin && <Codes me={me} school={school} role="principal" />}
            <Codes me={me} school={school} role="teacher" />
          </Part>
          <Part of="courses" expand><details className="panel" open={offered.length === 0}>
            <summary>Courses and strands ({offered.length})</summary>
            <p className="note">Students find this school under each one you tick.{offered.length === 0 && " Until then, it is only in the list of all schools."}</p>
            <ProgramsForm school={school.id} programs={programs} offered={offered.map((p) => p.id)} />
          </details></Part>
          <Part of="principals teachers students classes" top><form className="panel field-form" action={`/${me.role}/dashboard`} role="search">
            <KeepSection />
            {admin && <input type="hidden" name="school" value={school.id} />}
            <div className="field">
              <label htmlFor="q">Search names, IDs or codes</label>
              <input id="q" name="q" type="search" defaultValue={search} maxLength={60} />
            </div>
            <button className="button">Search</button>
          </form></Part>
          {admin && (
            <Part of="settings">
              <div className="panel">
                <FieldForm action={superviseAction} name="typed" label="New name for this school" submit="Rename school"
                  hint="Its link stays the same." hidden={{ change: "rename-school", id: school.id }} inputProps={{ maxLength: 80 }} />
              </div>
              <details className="panel">
                <summary>Delete this school</summary>
                <FieldForm action={superviseAction} name="typed" label="Type the school's name to confirm" submit="Delete school forever"
                  hint="Everyone in it, their classes and their messages are deleted. This can't be undone."
                  hidden={{ change: "delete-school", id: school.id }} inputProps={{ maxLength: 80 }} />
              </details>
            </Part>
          )}
        </aside>
      </Sections>
    </Shell>
  );
}
