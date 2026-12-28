import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { signUpAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";
import { roleFromPath } from "@/lib/roles";

export const metadata: Metadata = { title: "Get an ID" };

export default async function SignUp({ params }: { params: Promise<{ who: string }> }) {
  const role = roleFromPath((await params).who);
  if (!role) notFound();
  const teacher = role === "teacher";
  return (
    <main className="narrow">
      <h1>Get a {role} ID</h1>
      <FieldForm action={signUpAction} name="name" label="Made-up name" submit="Get my ID" password="new-password"
        hidden={{ role }}
        extra={teacher ? { name: "teacher_code", label: "School teacher code", maxLength: 40, required: true } : undefined}
        hint="Test version: don't use a real name. Passwords need at least 8 characters."
        inputProps={{ maxLength: 60, placeholder: teacher ? "e.g. Ms. Fern Sampleton" : "e.g. Kiwi Sampleton" }} />
      <p>Already have an ID? <Link href={`/${role}/signin`}>Sign in</Link></p>
    </main>
  );
}
