import Link from "next/link";
import { signOutAction } from "@/app/actions";
import { SchoolPicker } from "@/components/picker";
import { getDb } from "@/lib/db";
import { listSchools } from "@/lib/schools";
import { currentStudent, lastSchool } from "@/lib/session";

export default async function Home() {
  const [me, last, schools] = await Promise.all([currentStudent(), lastSchool(), getDb().then(listSchools)]);
  const mine = schools.find((s) => s.slug === last);
  return (
    <main className="narrow">
      <h1>Find your school</h1>
      {me ? (
        <section className="panel suggestion">
          <p>You&apos;re signed in as {me.name}{me.school && ` at ${me.school}`}.</p>
          <div className="row">
            <Link href="/dashboard" className="button">Go to my dashboard</Link>
            <form action={signOutAction}><button className="button quiet">Sign out</button></form>
          </div>
        </section>
      ) : mine && (
        <section className="panel suggestion" aria-label="Your last school">
          <p>Is this your school?</p>
          <h2>{mine.name}</h2>
          <Link href={`/s/${mine.slug}`} className="button">Yes, continue</Link>
          <p className="note">If not, find yours below.</p>
        </section>
      )}
      <SchoolPicker schools={schools.map(({ slug, name }) => ({ slug, name }))} />
    </main>
  );
}
