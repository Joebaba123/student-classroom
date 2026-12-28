import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { signInAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";
import { roleFromPath } from "@/lib/roles";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({ params }: { params: Promise<{ who: string }> }) {
  const role = roleFromPath((await params).who);
  if (!role) notFound();
  const teacher = role === "teacher";
  return (
    <main className="narrow">
      <h1>{teacher ? "Teacher sign-in" : "Student sign-in"}</h1>
      <FieldForm action={signInAction} name="student_no" label={teacher ? "Teacher ID" : "Student ID"} submit="Sign in"
        password="current-password" hidden={{ role }}
        inputProps={{ autoComplete: "username", placeholder: teacher ? "TC-" : "SC-", maxLength: 20, className: "code" }} />
      <p className="note">Forgot your password? This version can&apos;t reset it, so get a new ID.</p>
      <p>No ID yet? <Link href={`/${role}/signup`}>Get one</Link></p>
    </main>
  );
}
