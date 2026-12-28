import Link from "next/link";
import { signOutAction } from "@/app/actions";
import { SchoolPicker } from "@/components/picker";
import { ENTRANCES } from "@/lib/roles";
import { getDb } from "@/lib/db";
import { listSchools } from "@/lib/schools";
import { lastSchool, signedIn } from "@/lib/session";

export default async function Home() {
  const [people, last, schools] = await Promise.all([signedIn(), lastSchool(), getDb().then(listSchools)]);
  const mine = schools.find((s) => s.slug === last);
  return (
    <main className="narrow">
      <h1>Find your school</h1>
      {people.length > 0 && (
        <ul className="rows" aria-label="Signed in on this browser">
          {people.map((p) => (
            <li key={p.role} aria-label={p.name}>
              <div>
                <h2>{p.name}</h2>
                <p className="note">Signed in as a {ENTRANCES[p.role].noun}{p.school && ` at ${p.school}`}</p>
              </div>
              <div className="row">
                <Link href={`/${p.role}/dashboard`} className="button">Open</Link>
                <form action={signOutAction}>
                  <input type="hidden" name="role" value={p.role} />
                  <button className="button quiet">Sign out</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
      {mine && (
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
