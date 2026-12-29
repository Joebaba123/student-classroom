import Link from "next/link";
import { signOutAction } from "@/app/actions";
import { Site } from "@/components/shell";
import { getDb } from "@/lib/db";
import { LEVEL_ORDER, LEVELS } from "@/lib/levels";
import { ENTRANCES } from "@/lib/roles";
import { findSchool } from "@/lib/schools";
import { lastSchool, signedIn } from "@/lib/session";

export default async function Home() {
  const [people, last] = await Promise.all([signedIn(), lastSchool()]);
  const mine = last ? await findSchool(await getDb(), last) : undefined;
  return (
    <Site>
      <main className="finder home">
        <div className="home-intro">
          <h1>Find your school</h1>
          <p>Choose your level, then your course or strand. You&apos;ll see only the schools that offer it.</p>
          <p>Already have an ID? Find your school the same way, then sign in.</p>
        </div>
        <div className="home-main">
        <ul className="ledger levels">
          {LEVEL_ORDER.map((l) => (
            <li key={l}>
              <Link href={`/find/${l}`}>{LEVELS[l].label}</Link>
              <p>{LEVELS[l].about}</p>
            </li>
          ))}
        </ul>
        {mine && (
          <section className="panel suggestion" aria-label="Your last school">
            <div>
              <p className="note">Is this your school?</p>
              <h2>{mine.name}</h2>
            </div>
            <Link href={`/s/${mine.slug}`} className="button">Yes, continue</Link>
          </section>
        )}
        {people.length > 0 && (
          <section className="stack">
            <h2>Signed in on this browser</h2>
            <ul className="rows" aria-label="Signed in on this browser">
              {people.map((p) => (
                <li key={p.role} aria-label={p.name}>
                  <div>
                    <h3>{p.name}</h3>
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
          </section>
        )}
        <p><Link href="/schools">See all schools</Link></p>
        </div>
      </main>
    </Site>
  );
}
