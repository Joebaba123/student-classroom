import type { Metadata } from "next";
import Link from "next/link";
import { IdCard } from "@/components/idcard";
import { Site } from "@/components/shell";
import { studies } from "@/lib/levels";
import { ENTRANCES } from "@/lib/roles";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Your ID" };

export default async function Welcome() {
  const me = await requireStudent({ pending: true });
  return (
    <Site><main className="narrow">
      <h1>This is your {ENTRANCES[me.role].noun} ID</h1>
      {me.school && <p>{me.school}</p>}
      <IdCard school={me.school} name={me.name} no={me.student_no} role={me.role} about={studies(me)} photo={me.has_photo} />
      <p>Write it down. You need it, with your password{me.school && " and your school"}, to sign in again. It&apos;s also on your dashboard.</p>
      <Link href={`/${me.role}/dashboard`} className="button">{me.approval === "approved" ? "Go to my dashboard" : "Next: show that it's you"}</Link>
    </main></Site>
  );
}
