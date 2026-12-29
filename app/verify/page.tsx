import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/components/shell";
import { CodeForm, EmailForm } from "@/components/verify";
import { getChallenge } from "@/lib/challenges";
import { getDb } from "@/lib/db";
import { isLocal, maskEmail, testCode } from "@/lib/mail";
import { challengeToken } from "@/lib/session";

export const metadata: Metadata = { title: "Check your email", robots: "noindex" };

export default async function Verify() {
  const c = await getChallenge(await getDb(), await challengeToken());
  if (!c)
    return (
      <Site><main className="narrow">
        <h1>This step has ended</h1>
        <p>It was finished already, or it took too long. If you&apos;re not signed in, find your school and sign in again.</p>
        <Link href="/" className="button">Find my school</Link>
      </main></Site>
    );
  const { purpose, next, email, student } = c;
  if (purpose === "email" && !email)
    return (
      <Site><main className="narrow sheet">
        <h1>Confirm your email</h1>
        {next === "welcome" && student && <p className="notice">Your ID is <strong>{student.student_no}</strong>. Write it down now.</p>}
        <p>We&apos;ll send a code there to keep your account safe. You also need this email if you forget your password.</p>
        <EmailForm />
      </main></Site>
    );
  return (
    <Site><main className="narrow sheet">
      <h1>{purpose === "reset" ? "Choose a new password" : "Enter your code"}</h1>
      {/* A reset says the same thing whether or not the ID exists. */}
      <p>{purpose === "reset" ? "If that ID has a confirmed email, we sent a 6-digit code there." : <>We sent a 6-digit code to <strong>{purpose === "email" ? email : maskEmail(email!)}</strong>.</>} It works for 10 minutes. If you don&apos;t see it, check your spam folder.</p>
      {isLocal() && email && <p className="notice">This is your own computer, so no email was sent. The code is <strong data-testid="local-code">{testCode(email)}</strong>.</p>}
      <CodeForm reset={purpose === "reset"} trust={next !== "security"} other={purpose === "email"} />
    </main></Site>
  );
}
