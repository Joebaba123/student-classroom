import type { Metadata } from "next";
import Link from "next/link";
import { signUpAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";

export const metadata: Metadata = { title: "Get a teacher ID" };

export default function TeacherSignUp() {
  return (
    <main className="narrow">
      <h1>Get a teacher ID</h1>
      <FieldForm action={signUpAction} name="name" label="Made-up name" submit="Get my ID" password="new-password"
        hidden={{ role: "teacher" }}
        hint="Students see this name. Test version: don't use a real one. Passwords need at least 8 characters."
        inputProps={{ maxLength: 60, placeholder: "e.g. Ms. Fern Sampleton" }} />
      <p>Already have an ID? <Link href="/signin">Sign in</Link></p>
      <p>Joining a class? <Link href="/signup">Get a student ID</Link></p>
    </main>
  );
}
