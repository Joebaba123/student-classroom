import type { Metadata } from "next";
import Link from "next/link";
import { signUpAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";

export const metadata: Metadata = { title: "Get a student ID" };

export default function SignUp() {
  return (
    <main className="narrow">
      <h1>Get a student ID</h1>
      <FieldForm action={signUpAction} name="name" label="Made-up name" submit="Get my ID" password="new-password"
        hint="Test version: don't use a real name. Passwords need at least 8 characters."
        inputProps={{ maxLength: 60, placeholder: "e.g. Kiwi Sampleton" }} />
      <p>Already have an ID? <Link href="/signin">Sign in</Link></p>
      <p>Teaching a class? <Link href="/signup/teacher">Get a teacher ID</Link></p>
    </main>
  );
}
