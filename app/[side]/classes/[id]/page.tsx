import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createGroupAction, joinGroupAction, leaveGroupAction, openChatAction } from "@/app/actions";
import { ButtonForm, FieldForm } from "@/components/forms";
import { Part, Sections } from "@/components/sections";
import { Shell } from "@/components/shell";
import { TeacherClass } from "@/components/teacher";
import { getClass } from "@/lib/classes";
import { getDb } from "@/lib/db";
import { toId } from "@/lib/params";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Class" };

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStudent();
  const id = toId((await params).id);
  if (me.role === "teacher") return <TeacherClass me={me} id={id} />;
  const cls = await getClass(await getDb(), me.id, id);
  if (!cls) notFound();
  const mine = cls.groups.find((g) => g.members.some((m) => m.id === me.id));
  const sections = [
    { id: "groups", label: "Groups" },
    ...(mine ? [] : [{ id: "new-group", label: "New group" }]),
    { id: "classmates", label: "Classmates" },
  ];
  return (
    <Shell sections={sections}>
      <div className="titlebar">
        <div>
          <h1>{cls.name}</h1>
          <p>{cls.teacher} · {cls.schedule}</p>
        </div>
        <div className="row">
          {cls.teacher_id && (
            <ButtonForm action={openChatAction} hidden={{ kind: "direct", id: cls.teacher_id }}>Message teacher</ButtonForm>
          )}
          <ButtonForm action={openChatAction} hidden={{ kind: "class", id: cls.id }} className="button">Open class chat</ButtonForm>
        </div>
      </div>
      <Sections items={sections}>
        <section>
          <Part of="groups">
          <h2>Groups</h2>
          {cls.groups.length === 0 && <p className="empty">No groups yet. Create the first one.</p>}
          <ul className="rows">
            {cls.groups.map((g) => (
              <li key={g.id} aria-label={g.name}>
                <div>
                  <h3>{g.name}{g === mine && <span className="mark">Your group</span>}</h3>
                  <p>{g.members.map((m) => m.name).join(", ") || "Nobody yet"}</p>
                  <p className="note">{g.members.length} of {g.max_members} places taken</p>
                </div>
                {g === mine ? (
                  <div className="row">
                    <ButtonForm action={openChatAction} hidden={{ kind: "group", id: g.id }}>Group chat</ButtonForm>
                    <ButtonForm action={leaveGroupAction} hidden={{ group_id: g.id }}>Leave group</ButtonForm>
                  </div>
                ) : !mine && g.members.length < g.max_members ? (
                  <ButtonForm action={joinGroupAction} hidden={{ group_id: g.id }}>Join group</ButtonForm>
                ) : null}
              </li>
            ))}
          </ul>
          </Part>
          {!mine && (
            <Part of={cls.groups.length ? "new-group" : "groups new-group"}><div className="panel">
              <FieldForm action={createGroupAction} name="name" label="New group name" submit="Create group"
                hint="You'll be its first member." hidden={{ class_id: cls.id }} inputProps={{ maxLength: 40 }} />
            </div></Part>
          )}
        </section>
        <aside><Part of="classmates">
          <h2>Classmates</h2>
          {cls.classmates.length === 0 && <p className="empty">You&apos;re the first one here.</p>}
          <ul className="rows">
            {cls.classmates.map((s) => (
              <li key={s.id} aria-label={s.name}>
                <span>{s.name}</span>
                <ButtonForm action={openChatAction} hidden={{ kind: "direct", id: s.id }}>Message</ButtonForm>
              </li>
            ))}
          </ul>
        </Part></aside>
      </Sections>
    </Shell>
  );
}
