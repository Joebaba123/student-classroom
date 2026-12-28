import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { signInAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";
import { ENTRANCES, roleFromPath } from "@/lib/roles";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({ params }: { params: Promise<{ who: string }> }) {
  const role = roleFromPath((await params).who);
  if (!role) notFound();
  const kind = role[0].toUpperCase() + role.slice(1);
  return (
    <main className="narrow">
      <h1>{kind} sign-in</h1>
      <FieldForm action={signInAction} name="student_no" label={`${kind} ID`} submit="Sign in"
        password="current-password" hidden={{ role }}
        inputProps={{ autoComplete: "username", placeholder: `${ENTRANCES[role].prefix}-`, maxLength: 20, className: "code" }} />
      <p className="note">Forgot your password? This version can&apos;t reset it, so get a new ID.</p>
      <p>No ID yet? <Link href={`/${role}/signup`}>Get one</Link></p>
    </main>
  );
}
