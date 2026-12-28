import type { Metadata } from "next";
import Link from "next/link";
import { signInAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";

export const metadata: Metadata = { title: "Sign in" };

export default function SignIn() {
  return (
    <main className="narrow">
      <h1>Sign in</h1>
      <FieldForm action={signInAction} name="student_no" label="Student or teacher ID" submit="Sign in" password="current-password"
        inputProps={{ autoComplete: "username", placeholder: "SC- or TC-", maxLength: 20, className: "code" }} />
      <p className="note">Forgot your password? This version can&apos;t reset it, so get a new ID.</p>
      <p>No ID yet? <Link href="/signup">Get one</Link></p>
    </main>
  );
}
