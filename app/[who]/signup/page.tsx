import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { signUpAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";
import { ENTRANCES, roleFromPath } from "@/lib/roles";

export const metadata: Metadata = { title: "Get an ID" };

export default async function SignUp({ params }: { params: Promise<{ who: string }> }) {
  const role = roleFromPath((await params).who);
  if (!role) notFound();
  return (
    <main className="narrow">
      <h1>Get a {role} ID</h1>
      <FieldForm action={signUpAction} name="name" label="Made-up name" submit="Get my ID" password="new-password"
        hidden={{ role }}
        extra={role === "principal" ? { name: "principal_code", label: "Principal code", maxLength: 40 } : undefined}
        hint="Test version: don't use a real name. Passwords need at least 8 characters."
        inputProps={{ maxLength: 60, placeholder: `e.g. ${ENTRANCES[role].example}` }} />
      <p>Already have an ID? <Link href={`/${role}/signin`}>Sign in</Link></p>
    </main>
  );
}
