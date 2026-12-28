import type { Metadata } from "next";
import Link from "next/link";
import { IdCard } from "@/components/shell";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Your ID" };

export default async function Welcome() {
  const me = await requireStudent();
  return (
    <main className="narrow">
      <h1>This is your {me.role} ID</h1>
      <IdCard name={me.name} no={me.student_no} role={me.role} />
      <p>Write it down. You need it, with your password, to sign in again. It&apos;s also on your dashboard.</p>
      <Link href="/dashboard" className="button">Go to my dashboard</Link>
    </main>
  );
}
