import Link from "next/link";
import { superviseAction } from "@/app/actions";
import type { Me } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { ENTRANCES } from "@/lib/roles";
import { ACTIVITY_LIMIT, PEOPLE_LIMIT, watch } from "@/lib/watching";
import { CodeMaker } from "./codes";
import { ButtonForm, FieldForm } from "./forms";
import { AutoRefresh, CopyButton } from "./live";
import { KeepSection, Part, Sections, ShowAdded } from "./sections";
import { Shell } from "./shell";

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;

function ago(at: Date): string {
  const minutes = Math.floor((Date.now() - at.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${count(Math.floor(minutes / 60), "hour")} ago`;
  return `${count(Math.floor(minutes / 1440), "day")} ago`;
}

export async function AdminDashboard({ me, search }: { me: Me; search: string }) {
  const { online, schools, people, activity, warnings, problems } = await watch(await getDb(), me.id, search);
  const sum = (key: "students" | "teachers") => schools.reduce((n, s) => n + s[key], 0);
  const wrong = warnings.length + problems.length;
  return (
    <Shell>
      <AutoRefresh seconds={10} />
      <h1>All schools</h1>
      <dl className="figures">
        <div><dt>Online now</dt><dd>{online}</dd></div>
        <div><dt>Schools</dt><dd>{schools.length}</dd></div>
        <div><dt>Students</dt><dd>{sum("students")}</dd></div>
        <div><dt>Teachers</dt><dd>{sum("teachers")}</dd></div>
        <div className={wrong ? "bad" : undefined}><dt>Problems</dt><dd>{wrong}</dd></div>
      </dl>
      <Sections items={[
        { id: "schools", label: "Schools" }, { id: "people", label: "People" }, { id: "problems", label: wrong ? `Problems (${wrong})` : "Problems" },
        { id: "codes", label: "Codes" }, { id: "add-school", label: "Add school" }, { id: "activity", label: "Activity" },
      ]}>
        <ShowAdded count={schools.length} from="add-school" to="schools" />
        <section>
          <Part of="problems">
          <h2 id="problems">Problems</h2>
          {wrong === 0 && <p className="empty">Nothing is going wrong right now.</p>}
          <ul className="rows" aria-label="Problems">
            {warnings.map((w) => (
              <li key={w.title}>
                <div>
                  <h3>{w.title}</h3>
                  <p>{w.cause}</p>
                  <p><strong>What to do:</strong> {w.todo}</p>
                  <p className="note">In the last hour</p>
                </div>
              </li>
            ))}
            {problems.map((p) => (
              <li key={p.id}>
                <div>
                  <h3>{p.title}</h3>
                  <p>{p.cause}</p>
                  <p><strong>What to do:</strong> {p.todo}</p>
                  <p className="note">
                    {count(p.times, "time")} · Last {ago(p.last_at)} · First {ago(p.first_at)}{p.last_person && ` · Last person: ${p.last_person}`}
                  </p>
                  <details><summary>Technical details</summary><p className="tech">{p.place}: {p.message}</p></details>
                </div>
                <div className="row">
                  <CopyButton text={[
                    "Please find and fix this problem in Student Classroom.", `Page: ${p.place}`, `Where: ${p.source}`, `Error: ${p.message}`,
                    `Times: ${p.times}`, `First: ${p.first_at.toISOString()} in version ${p.first_version}`,
                    `Last: ${p.last_at.toISOString()} in version ${p.last_version}`,
                  ].join("\n")}>Copy for Claude</CopyButton>
                  <ButtonForm action={superviseAction} hidden={{ change: "fixed", id: p.id }}>Mark as fixed</ButtonForm>
                </div>
              </li>
            ))}
          </ul>
          </Part>

          <Part of="schools">
          <h2 id="schools">Schools</h2>
          <ul className="rows" aria-label="Schools">
            {schools.map((s) => (
              <li key={s.id} aria-label={s.name}>
                <div>
                  <h3>{s.name}</h3>
                  <p>{count(s.students, "student")} · {count(s.teachers, "teacher")} · {s.principals ? count(s.principals, "principal") : "no principal yet"}</p>
                  <p className="note">{s.online} online · Link: <Link href={`/s/${s.slug}`}>/s/{s.slug}</Link></p>
                </div>
                <Link className="button quiet" href={`/admin/dashboard?school=${s.id}`}>Open</Link>
              </li>
            ))}
          </ul>
          </Part>

          <Part of="people">
          <h2 id="people">People</h2>
          {people.length === 0 && <p className="empty">Nobody matches your search.</p>}
          <ul className="rows" aria-label="People">
            {people.map((p) => (
              <li key={p.id} aria-label={p.name}>
                <div>
                  <h3>{p.name}</h3>
                  <p className="note">{ENTRANCES[p.role].noun} · {p.student_no}{p.school && ` · ${p.school}`}</p>
                </div>
                <span className={p.online ? "presence on" : "presence"}>{p.online ? "Online" : p.last_seen_at ? `Offline, seen ${ago(p.last_seen_at)}` : "Offline, not seen yet"}</span>
              </li>
            ))}
          </ul>
          {people.length === PEOPLE_LIMIT && <p className="note">Showing the first {PEOPLE_LIMIT}. Search to find others.</p>}
          </Part>
        </section>
        <aside>
          {schools.length > 0 && (
            <Part of="codes"><div className="panel codebox">
              <h2>Make a code</h2>
              <p className="note">Choose a school, then press a button. Each code gets one person an ID.</p>
              <CodeMaker roles={["principal", "teacher"]} schools={schools.map(({ id, name }) => ({ id, name }))} />
            </div></Part>
          )}
          <Part of="add-school"><div className="panel">
            <FieldForm action={superviseAction} name="typed" label="New school's name" submit="Add school" hidden={{ change: "add-school" }}
              hint="Then open the school to choose its courses." inputProps={{ maxLength: 80 }} />
          </div></Part>
          <Part of="schools people" top><form className="panel field-form" action="/admin/dashboard" role="search">
            <KeepSection />
            <div className="field">
              <label htmlFor="q">Search people or schools</label>
              <input id="q" name="q" type="search" defaultValue={search} maxLength={60} />
            </div>
            <button className="button">Search</button>
          </form></Part>
          <Part of="activity"><section className="panel">
            <h2 id="activity">What&apos;s happening</h2>
            {activity.length === 0 && <p className="empty">Nothing yet.</p>}
            <ol className="feed" aria-label="Activity">
              {activity.map((a) => (
                <li key={a.id}>
                  <p><strong>{a.actor}</strong> {a.what}</p>
                  <p className="note">{a.school && `${a.school} · `}{ago(a.at)}</p>
                </li>
              ))}
            </ol>
            {activity.length === ACTIVITY_LIMIT && <p className="note">The latest {ACTIVITY_LIMIT}. Message text is never shown.</p>}
          </section></Part>
        </aside>
      </Sections>
    </Shell>
  );
}
