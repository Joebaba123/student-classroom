import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { openChatAction } from "@/app/actions";
import { Avatar } from "@/components/avatar";
import { ButtonForm } from "@/components/forms";
import { Shell } from "@/components/shell";
import { getDb } from "@/lib/db";
import { listStaff, type Contact } from "@/lib/messages";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Contact staff" };

function Staff({ people }: { people: Contact[] }) {
  return (
    <ul className="rows">
      {people.map((p) => (
        <li key={p.id} aria-label={p.name}>
          <Avatar name={p.name} />
          <div>
            <h3>{p.name}</h3>
            <p className="note">{p.role === "principal" ? "Principal" : p.classes.join(", ") || "Teacher"}</p>
          </div>
          <ButtonForm action={openChatAction} hidden={{ kind: "direct", id: p.id }}>Message</ButtonForm>
        </li>
      ))}
    </ul>
  );
}

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const me = await requireStudent();
  if (me.role === "admin") notFound();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.slice(0, 60) : "";
  const staff = await listStaff(await getDb(), me.id, search);
  const of = (role: Contact["role"]) => staff.filter((p) => p.role === role);
  const none = (who: string) => <p className="empty">{search ? "Nobody matches your search." : `No ${who} at your school has an ID yet.`}</p>;
  return (
    <Shell>
      <h1>Contact staff</h1>
      <p className="lead">
        Messages here are private, between you and the person you choose.
        {me.role === "student" && " Your first message comes with an introduction already written for you."}
      </p>
      <form className="search" role="search" action={`/${me.role}/contact`}>
        <label htmlFor="q">Search by name</label>
        <div className="row"><input id="q" name="q" type="search" defaultValue={search} maxLength={60} /><button className="button">Search</button></div>
      </form>
      <div className="stack">
        {me.role !== "principal" || of("principal").length > 0 ? <><h2>Principal</h2>{of("principal").length ? <Staff people={of("principal")} /> : none("principal")}</> : null}
        <h2>Teachers</h2>
        {of("teacher").length ? <Staff people={of("teacher")} /> : none(me.role === "teacher" ? "other teacher" : "teacher")}
      </div>
    </Shell>
  );
}
