import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { signOutAction } from "@/app/actions";
import { IdCard } from "@/components/shell";
import { ENTRANCES, roleFromPath } from "@/lib/roles";
import { currentStudent } from "@/lib/session";

type Props = { params: Promise<{ who: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const role = roleFromPath((await params).who);
  return { title: role && ENTRANCES[role].label };
}

export default async function Entrance({ params }: Props) {
  const role = roleFromPath((await params).who);
  if (!role) notFound();
  const me = await currentStudent();
  if (me?.role === role) redirect("/dashboard");
  // One browser holds one sign-in, so say so instead of opening the wrong side.
  if (me)
    return (
      <main className="narrow">
        <h1>You&apos;re signed in as a {me.role}</h1>
        <p>This browser is signed in as {me.name} ({me.student_no}). Sign out to use the {role} side.</p>
        <form action={signOutAction}>
          <input type="hidden" name="to" value={role} />
          <button className="button">Sign out and continue</button>
        </form>
        <p><Link href="/dashboard">Go back to my dashboard</Link></p>
      </main>
    );
  const entrance = ENTRANCES[role];
  return (
    <main className="landing">
      <div>
        <p><span className="mark lone">{entrance.label}</span></p>
        <h1>{entrance.title}</h1>
        <p className="lead">{entrance.lead}</p>
        <div className="row">
          <Link href={`/${role}/signup`} className="button">Get a {role} ID</Link>
          <Link href={`/${role}/signin`} className="button quiet">Sign in</Link>
        </div>
        <p className="note">This is a test version. Please use a made-up name.</p>
      </div>
      <IdCard name="Your name here" no={`${entrance.prefix}-······`} role={role} />
    </main>
  );
}
