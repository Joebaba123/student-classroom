import Link from "next/link";
import { notFound } from "next/navigation";
import { createClassAction, createClassGroupAction, manageClassAction, openChatAction } from "@/app/actions";
import type { Me } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { HOME } from "@/lib/sections";
import { getTaught, listTaught } from "@/lib/teaching";
import { ButtonForm, FieldForm, PickForm } from "./forms";
import { IdCard } from "./idcard";
import { Part, Sections, ShowAdded } from "./sections";
import { Shell } from "./shell";

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;

export async function TeacherDashboard({ me }: { me: Me }) {
  const classes = await listTaught(await getDb(), me.id);
  return (
    <Shell sections={HOME.teacher}>
      <Sections items={HOME.teacher}>
        <section><Part of="classes">
          <h1>Classes I teach</h1>
          {classes.length === 0 ? (
            <p className="empty">No classes yet. Create one to get a code for your students.</p>
          ) : (
            <ul className="cards">
              {classes.map((c) => (
                <li key={c.id} className={`card tab-${c.id % 4}`}>
                  <h2><Link href={`/teacher/classes/${c.id}`}>{c.name}</Link></h2>
                  <p>{c.schedule}</p>
                  <p className="card-foot">
                    Code <strong>{c.code}</strong> · {count(c.students, "student")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Part></section>
        <aside>
          <Part of="id"><IdCard school={me.school} name={me.name} no={me.student_no} role="teacher" photo={me.has_photo} /></Part>
          <Part of={classes.length ? "new-class" : "classes new-class"}><div className="panel">
            <FieldForm action={createClassAction} name="name" label="New class name" submit="Create class"
              hint="You'll get a code to share." inputProps={{ maxLength: 60 }}
              extra={{ name: "schedule", label: "Schedule (optional)", placeholder: "e.g. Mon & Wed, 8:00 AM", maxLength: 60 }} />
          </div></Part>
        </aside>
      </Sections>
    </Shell>
  );
}

const CLASS = [
  { id: "students", label: "Students" }, { id: "groups", label: "Groups" },
  { id: "new-group", label: "New group" }, { id: "code", label: "Class code" },
];

export async function TeacherClass({ me, id }: { me: Me; id: number }) {
  const cls = await getTaught(await getDb(), me.id, id);
  if (!cls) notFound();
  return (
    <Shell sections={CLASS}>
      <div className="titlebar">
        <div>
          <h1>{cls.name}</h1>
          <p>{cls.schedule}</p>
        </div>
        <ButtonForm action={openChatAction} hidden={{ kind: "class", id: cls.id }} className="button">Open class chat</ButtonForm>
      </div>
      <Sections items={CLASS}>
        <ShowAdded count={cls.groups.length} from="new-group" to="groups" />
        <section>
          <Part of="students">
          <h2>Students ({cls.roster.length})</h2>
          {cls.roster.length === 0 && <p className="empty">Nobody has joined yet. Share the class code with your students.</p>}
          <ul className="rows">
            {cls.roster.map((s) => (
              <li key={s.id} aria-label={s.name}>
                <div>
                  <h3>{s.name}</h3>
                  <p className="note">{[s.studies, s.student_no].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="row">
                  <PickForm action={manageClassAction} name="group_id" label={`Group for ${s.name}`} value={s.group_id ?? 0}
                    hidden={{ change: "set-group", class_id: cls.id, student_id: s.id }}
                    options={[
                      { value: 0, label: "No group" },
                      ...cls.groups.map((g) => ({
                        value: g.id, label: g.name, disabled: g.members >= g.max_members && g.id !== s.group_id,
                      })),
                    ]} />
                  <ButtonForm action={openChatAction} hidden={{ kind: "direct", id: s.id }}>Message</ButtonForm>
                  <ButtonForm action={manageClassAction} className="button quiet danger"
                    hidden={{ change: "remove", class_id: cls.id, student_id: s.id }}
                    confirm={`Remove ${s.name} from ${cls.name}? They also leave their group, and can't rejoin unless you allow it.`}>
                    Remove
                  </ButtonForm>
                </div>
              </li>
            ))}
          </ul>
          </Part>
          <Part of="groups">
          <h2>Groups</h2>
          {cls.groups.length === 0 && <p className="empty">No groups yet. Create one here, or let students make their own.</p>}
          <ul className="rows">
            {cls.groups.map((g) => (
              <li key={g.id} aria-label={g.name}>
                <div>
                  <h3>{g.name}</h3>
                  <p>{cls.roster.filter((s) => s.group_id === g.id).map((s) => s.name).join(", ") || "Nobody yet"}</p>
                  <p className="note">{g.members} of {g.max_members} places taken · {count(g.messages, "message")}</p>
                </div>
                <div className="row">
                <ButtonForm action={openChatAction} hidden={{ kind: "group", id: g.id }}>View chat</ButtonForm>
                <ButtonForm action={manageClassAction} className="button quiet danger"
                  hidden={{ change: "delete-group", class_id: cls.id, group_id: g.id }}
                  confirm={`Delete ${g.name} and its chat (${count(g.messages, "message")})? This can't be undone. Its members stay in the class.`}>
                  Delete group
                </ButtonForm>
                </div>
              </li>
            ))}
          </ul>
          </Part>
          <Part of={cls.groups.length ? "new-group" : "groups new-group"}><div className="panel">
            <FieldForm action={createClassGroupAction} name="name" label="New group name" submit="Create group"
              hint="Students can join it themselves, or you can place them from the student list."
              hidden={{ class_id: cls.id }} inputProps={{ maxLength: 40 }}
              extra={{ name: "size", label: "Most students (2 to 50)", placeholder: "5", maxLength: 2 }} />
          </div></Part>
          {cls.removed.length > 0 && (
            <Part of="students">
              <h2>Removed</h2>
              <ul className="rows">
                {cls.removed.map((s) => (
                  <li key={s.id} aria-label={`${s.name}, removed`}>
                    <div>
                      <h3>{s.name}</h3>
                      <p className="note">{s.student_no}</p>
                    </div>
                    <ButtonForm action={manageClassAction} hidden={{ change: "allow", class_id: cls.id, student_id: s.id }}>
                      Allow to rejoin
                    </ButtonForm>
                  </li>
                ))}
              </ul>
            </Part>
          )}
        </section>
        <aside>
          <Part of={cls.roster.length ? "code" : "students code"}><div className="panel codebox">
            <h2>Class code</h2>
            <p className="classcode" data-testid="class-code">{cls.code}</p>
            <p className="note">Students enter this on their dashboard to join.</p>
            <ButtonForm action={manageClassAction} hidden={{ change: "new-code", class_id: cls.id }}
              confirm="Change the class code? The old one stops working. Students already in the class stay.">
              Change code
            </ButtonForm>
          </div></Part>
          <Part of="code"><div className="panel codebox">
            <h2>Class chat</h2>
            <p className="note">{count(cls.messages, "message")}</p>
            {cls.messages > 0 && (
              <ButtonForm action={manageClassAction} className="button quiet danger"
                hidden={{ change: "delete-class-chat", class_id: cls.id }}
                confirm={`Delete all ${count(cls.messages, "message")} in the class chat, for everyone? This can't be undone.`}>
                Delete class chat
              </ButtonForm>
            )}
          </div></Part>
        </aside>
      </Sections>
    </Shell>
  );
}
