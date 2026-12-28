import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { signOutAction } from "@/app/actions";
import { IdCard } from "@/components/shell";
import { roleFromPath } from "@/lib/roles";
import { currentStudent } from "@/lib/session";

type Props = { params: Promise<{ who: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).who === "teacher" ? "For teachers" : "For students" };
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
  const teacher = role === "teacher";
  return (
    <main className="landing">
      <div>
        <p><span className="mark lone">{teacher ? "For teachers" : "For students"}</span></p>
        <h1>{teacher ? "Your class, on one code." : "Your classes, on one ID."}</h1>
        <p className="lead">
          {teacher
            ? "Create a class, share its code, and keep up with your students. You need the teacher code from your school."
            : "Get a student ID, join a class with the code from your teacher, and work with your group."}
        </p>
        <div className="row">
          <Link href={`/${role}/signup`} className="button">Get a {role} ID</Link>
          <Link href={`/${role}/signin`} className="button quiet">Sign in</Link>
        </div>
        <p className="note">This is a test version. Please use a made-up name.</p>
      </div>
      <IdCard name="Your name here" no={teacher ? "TC-······" : "SC-······"} role={role} />
    </main>
  );
}
