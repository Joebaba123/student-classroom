import { createHash } from "node:crypto";
import type { Role } from "./accounts";
import type { Db } from "./db";
import { explain, type Finding, type Problem } from "./explain";
import { requireSupervisor } from "./supervising";

/** Pages report in every minute, so someone quiet for two minutes has left. */
const ONLINE = `(s.last_seen_at > now() - interval '2 minutes'
  and exists (select 1 from sessions x where x.student_id = s.id and x.expires_at > now()))`;
const KEEP_DAYS = 30;
export const PEOPLE_LIMIT = 100;
export const ACTIVITY_LIMIT = 60;

export async function markSeen(db: Db, id: number): Promise<void> {
  await db.query("update students set last_seen_at = now() where id = $1", [id]);
}

type Kind = "did" | "wrong-password" | "wrong-code";
interface Actor { id?: number; name: string; student_no?: string; school_id: number | null }

/**
 * Adds a line to the activity list. `quietMinutes` skips it if the same person
 * did the same thing that recently. Never pass what a message says. A failure
 * here must not spoil what the person was doing, so it is only logged.
 */
export async function record(db: Db, actor: Actor, what: string, { kind = "did" as Kind, quietMinutes = 0 } = {}): Promise<void> {
  try {
    const who = actor.student_no ? `${actor.name} (${actor.student_no})` : actor.name;
    await db.query(
      `insert into activity (school_id, actor_id, actor, kind, what)
       select $1::int, $2::int, $3::text, $4::text, $5::text
       where not exists (select 1 from activity where $6::int > 0 and actor_id = $2::int and what = $5::text
         and at > now() - make_interval(mins => $6::int))`,
      [actor.school_id, actor.id ?? null, who, kind, what, quietMinutes],
    );
    if (Math.random() < 0.01) await db.query("delete from activity where at < now() - make_interval(days => $1)", [KEEP_DAYS]);
  } catch (e) {
    console.error("Could not record activity:", e);
  }
}

/** Notes a refused password, if the ID exists. */
export async function recordWrongPassword(db: Db, studentNo: string): Promise<void> {
  const [who] = await db.query<{ name: string; student_no: string; school_id: number | null }>(
    "select name, student_no, school_id from students where student_no = $1", [studentNo],
  );
  if (who) await record(db, who, "typed a wrong password", { kind: "wrong-password" });
}

const VERSION = process.env.APP_VERSION ?? "dev";
/** Anyone can send browser errors, so there is a limit on how many new ones a day are kept. */
const NEW_BROWSER_PROBLEMS_A_DAY = 100;

export async function reportProblem(
  db: Db,
  p: { source: "server" | "browser"; message: string; place: string; person?: string },
  version = VERSION,
): Promise<void> {
  // Ids and numbers differ between repeats of one problem, so they don't count.
  const plain = (s: string, max: number) => s.split("\0").join("").trim().slice(0, max);
  const message = plain(p.message, 500) || "Unknown error";
  const place = plain(p.place.split(/[?#]/)[0], 120).replace(/\/\d+/g, "/#") || "/";
  const fingerprint = createHash("sha256").update([p.source, place, message.replace(/\d+/g, "#")].join("\n")).digest("hex");
  if (p.source === "browser") {
    const [{ full }] = await db.query<{ full: boolean }>(
      `select count(*) >= $2 as full from problems
       where source = 'browser' and first_at > now() - interval '1 day' and not exists (select 1 from problems where fingerprint = $1)`,
      [fingerprint, NEW_BROWSER_PROBLEMS_A_DAY],
    );
    if (full) return;
  }
  // One that was marked as fixed opens again if it comes back.
  await db.query(
    `insert into problems (fingerprint, source, message, place, first_version, last_version, last_person)
     values ($1, $2, $3, $4, $5, $5, $6)
     on conflict (fingerprint) do update set times = problems.times + 1, last_at = now(), message = excluded.message,
       last_version = excluded.last_version, last_person = coalesce(excluded.last_person, problems.last_person), fixed_at = null`,
    [fingerprint, p.source, message, place, version, p.person ?? null],
  );
}

export async function markFixed(db: Db, adminId: number, problemId: number): Promise<void> {
  await requireSupervisor(db, adminId, null);
  await db.query("update problems set fixed_at = now() where id = $1", [problemId]);
}

export interface WatchedSchool { id: number; slug: string; name: string; students: number; teachers: number; principals: number; online: number }
export interface WatchedPerson { id: number; name: string; student_no: string; role: Role; school: string | null; online: boolean; last_seen_at: Date | null }
export interface Happening { id: string; at: Date; actor: string; what: string; school: string | null }

/** Everything on the super admin's page. `search` narrows the list of people. */
export async function watch(db: Db, adminId: number, search = "", version = VERSION) {
  await requireSupervisor(db, adminId, null);
  const match = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const [[{ online }], schools, people, activity, problems, guesses] = await Promise.all([
    db.query<{ online: number }>(`select count(*)::int as online from students s where ${ONLINE}`),
    db.query<WatchedSchool>(
      `select c.id, c.slug, c.name, count(*) filter (where s.role = 'student')::int as students,
         count(*) filter (where s.role = 'teacher')::int as teachers,
         count(*) filter (where s.role = 'principal')::int as principals,
         count(*) filter (where ${ONLINE})::int as online
       from schools c left join students s on s.school_id = c.id group by c.id order by lower(c.name)`,
    ),
    db.query<WatchedPerson>(
      `select s.id, s.name, s.student_no, s.role, c.name as school, coalesce(${ONLINE}, false) as online, s.last_seen_at
       from students s left join schools c on c.id = s.school_id
       where s.name ilike $1 or s.student_no ilike $1 or c.name ilike $1
       order by coalesce(${ONLINE}, false) desc, s.last_seen_at desc nulls last, s.id desc limit $2`,
      [match, PEOPLE_LIMIT],
    ),
    db.query<Happening>(
      `select a.id::text, a.at, a.actor, a.what, c.name as school from activity a left join schools c on c.id = a.school_id
       order by a.id desc limit $1`,
      [ACTIVITY_LIMIT],
    ),
    db.query<Problem>("select * from problems where fixed_at is null order by last_at desc limit 50"),
    db.query<{ kind: string; actor: string; school: string | null; n: number }>(
      `select a.kind, case when a.kind = 'wrong-password' then a.actor else '' end as actor, c.name as school, count(*)::int as n
       from activity a left join schools c on c.id = a.school_id
       where a.at > now() - interval '1 hour' and a.kind in ('wrong-password', 'wrong-code')
       group by 1, 2, 3 having count(*) >= 5 order by n desc`,
    ),
  ]);
  const warnings: Finding[] = guesses.map((g) =>
    g.kind === "wrong-password"
      ? {
          title: `${g.n} wrong passwords for ${g.actor}`,
          cause: "They forgot their password, or someone else is trying to get in.",
          todo: "After 5 wrong tries the ID locks for 15 minutes. If it wasn't them, tell them to keep their password secret.",
        }
      : {
          title: `${g.n} wrong sign-up codes ${g.school ? `at ${g.school}` : "on the super admin page"}`,
          cause: "Someone may be guessing codes to get an ID they shouldn't have, or people are using an old code.",
          todo: g.school ? "Ask the principal whether a teacher is having trouble. Codes work only once." : "If it wasn't you, change the ADMIN_CODE secret.",
        },
  );
  return { online, schools, people, activity, warnings, problems: problems.map((p) => ({ ...p, ...explain(p, version) })) };
}
