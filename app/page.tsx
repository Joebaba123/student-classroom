import Link from "next/link";
import { redirect } from "next/navigation";
import { IdCard } from "@/components/shell";
import { currentStudent } from "@/lib/session";

export default async function Home() {
  if (await currentStudent()) redirect("/dashboard");
  return (
    <main className="landing">
      <div>
        <h1>Your classes, on one ID.</h1>
        <p className="lead">Get a student ID, join a class with the code from your teacher, and work with your group.</p>
        <div className="row">
          <Link href="/signup" className="button">Get a student ID</Link>
          <Link href="/signin" className="button quiet">Sign in</Link>
        </div>
        <p>Teaching a class? <Link href="/signup/teacher">Get a teacher ID</Link></p>
        <p className="note">This is a test version. Please use a made-up name.</p>
      </div>
      <IdCard name="Your name here" no="SC-······" />
    </main>
  );
}
