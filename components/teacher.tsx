import Link from "next/link";
import { notFound } from "next/navigation";
import { createClassAction, manageClassAction, openChatAction } from "@/app/actions";
import type { Student } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { getTaught, listTaught } from "@/lib/teaching";
import { ButtonForm, FieldForm } from "./forms";
import { IdCard, Shell } from "./shell";

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;

export async function TeacherDashboard({ me }: { me: Student }) {
  const classes = await listTaught(await getDb(), me.id);
  return (
    <Shell>
      <div className="dash">
        <section>
          <h1>Classes I teach</h1>
          {classes.length === 0 ? (
            <p className="empty">No classes yet. Create one to get a code for your students.</p>
          ) : (
            <ul className="cards">
              {classes.map((c) => (
                <li key={c.id} className={`card tab-${c.id % 4}`}>
                  <h2><Link href={`/classes/${c.id}`}>{c.name}</Link></h2>
                  <p>{c.schedule}</p>
                  <p className="card-foot">
                    Code <strong>{c.code}</strong> · {count(c.students, "student")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside>
          <IdCard name={me.name} no={me.student_no} role="teacher" />
          <div className="panel">
            <FieldForm action={createClassAction} name="name" label="New class name" submit="Create class"
              hint="You'll get a code to share." inputProps={{ maxLength: 60 }}
              extra={{ name: "schedule", label: "Schedule (optional)", placeholder: "e.g. Mon & Wed, 8:00 AM", maxLength: 60 }} />
          </div>
        </aside>
      </div>
    </Shell>
  );
}

export async function TeacherClass({ me, id }: { me: Student; id: number }) {
  const cls = await getTaught(await getDb(), me.id, id);
  if (!cls) notFound();
  return (
    <Shell>
      <div className="titlebar">
        <div>
          <h1>{cls.name}</h1>
          <p>{cls.schedule}</p>
        </div>
        <ButtonForm action={openChatAction} hidden={{ kind: "class", id: cls.id }} className="button">Open class chat</ButtonForm>
      </div>
      <div className="dash">
        <section>
          <h2>Students ({cls.roster.length})</h2>
          {cls.roster.length === 0 && <p className="empty">Nobody has joined yet. Share the class code with your students.</p>}
          <ul className="rows">
            {cls.roster.map((s) => (
              <li key={s.id} aria-label={s.name}>
                <div>
                  <h3>{s.name}</h3>
                  <p className="note">{s.student_no} · {s.group_name ?? "No group yet"}</p>
                </div>
                <div className="row">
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
          {cls.groups.length > 0 && (
            <>
              <h2>Groups</h2>
              <ul className="rows">
                {cls.groups.map((g) => (
                  <li key={g.id} aria-label={g.name}>
                    <div>
                      <h3>{g.name}</h3>
                      <p className="note">{count(g.members, "member")} · {count(g.messages, "message")}</p>
                    </div>
                    {g.messages > 0 && (
                      <ButtonForm action={manageClassAction} className="button quiet danger"
                        hidden={{ change: "delete-group-chat", class_id: cls.id, group_id: g.id }}
                        confirm={`Delete all ${count(g.messages, "message")} in the ${g.name} chat, for everyone? This can't be undone. The group stays.`}>
                        Delete chat
                      </ButtonForm>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {cls.removed.length > 0 && (
            <>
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
            </>
          )}
        </section>
        <aside>
          <div className="panel codebox">
            <h2>Class code</h2>
            <p className="classcode" data-testid="class-code">{cls.code}</p>
            <p className="note">Students enter this on their dashboard to join.</p>
            <ButtonForm action={manageClassAction} hidden={{ change: "new-code", class_id: cls.id }}
              confirm="Change the class code? The old one stops working. Students already in the class stay.">
              Change code
            </ButtonForm>
          </div>
          <div className="panel codebox">
            <h2>Class chat</h2>
            <p className="note">{count(cls.messages, "message")}</p>
            {cls.messages > 0 && (
              <ButtonForm action={manageClassAction} className="button quiet danger"
                hidden={{ change: "delete-class-chat", class_id: cls.id }}
                confirm={`Delete all ${count(cls.messages, "message")} in the class chat, for everyone? This can't be undone.`}>
                Delete class chat
              </ButtonForm>
            )}
          </div>
        </aside>
      </div>
    </Shell>
  );
}
