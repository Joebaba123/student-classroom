import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import type { Db, Queryable } from "./db";
import { UserError, WrongGuess } from "./errors";
import type { Level } from "./levels";
import { checkPassword } from "./passwords";
import { ENTRANCES } from "./roles";

export type Role = "student" | "teacher" | "principal" | "admin";

/** Anyone with an account. The kinds differ only by role. Only the super admin has no school. */
export interface Student {
  id: number;
  role: Role;
  student_no: string;
  name: string;
  school_id: number | null;
}
/** The person using the site now. */
export interface Me extends Student {
  school: string | null;
  school_slug: string | null;
  last_name: string | null;
  first_name: string | null;
  middle_initial: string | null;
  suffix: string | null;
  year_level: string | null;
  program: string | null;
  program_slug: string | null;
  level: Level | null;
  /** Whether their last visit was recorded a while ago. */
  stale: boolean;
  /** Set once a code sent there came back. */
  email: string | null;
  /** New staff send pictures and wait before they can use the site. */
  approval: "photos" | "waiting" | "approved";
  review_note: string | null;
  /** Whether their ID card has a picture. */
  has_photo: boolean;
}

export const SESSION_DAYS = 14;
const MAX_FAILURES = 5;
// No 0/O, 1/I/L or U, so an ID survives being read aloud or copied by hand.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

export function randomCode(length: number): string {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

/** Accepts "sc 7k3m9q", "7K3M9Q" and similar. Without a prefix, `role` decides it. */
export function normalizeStudentNo(input: string, role: Role = "student"): string {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length === 8 && /^(SC|TC|PR|AD)/.test(s) ? `${s.slice(0, 2)}-${s.slice(2)}` : `${ENTRANCES[role].prefix}-${s}`;
}

// The embedded database is only ever on a developer's own computer.
const LOCAL_ADMIN_CODE = "LOCAL-SUPER-ADMIN";

/** Whether this is the private code for becoming the super admin. With none set, nobody can. */
export function isAdminCode(input: string): boolean {
  const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const expected = clean(process.env.ADMIN_CODE ?? (process.env.DATABASE_URL ? "" : LOCAL_ADMIN_CODE));
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return expected.length >= 12 && timingSafeEqual(digest(clean(input)), digest(expected));
}

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 32, (e, key) => (e ? reject(e) : resolve(key))),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(":");
  // Derive a key even when there is nothing to compare with, so that response
  // time does not reveal which IDs exist.
  const actual = await derive(password, Buffer.from(salt ?? "", "hex"));
  const expected = Buffer.from(key ?? "", "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Creates an account. lib/schools.ts checks first whether the person may have it. */
export async function register(db: Queryable, rawName: string, password: string, role: Role, schoolId: number | null): Promise<Student> {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name || name.length > 60) throw new UserError("Enter a name of 1 to 60 characters.");
  checkPassword(password, name);
  const hash = await hashPassword(password);
  for (let attempt = 0; attempt < 5; attempt++) {
    const [student] = await db.query<Student>(
      `insert into students (student_no, name, password_hash, role, school_id) values ($1, $2, $3, $4, $5)
       on conflict (student_no) do nothing returning id, student_no, name, role, school_id`,
      [`${ENTRANCES[role].prefix}-${randomCode(6)}`, name, hash, role, schoolId],
    );
    if (student) return student;
  }
  throw new Error("Could not find an unused ID.");
}

/**
 * Whether this is the account's password. The try is counted before checking, so
 * that many guesses sent at the same moment can't get past the lock.
 */
async function tryPassword(db: Db, id: number | undefined, password: string): Promise<boolean> {
  const [row] = id === undefined ? [] : await db.query<{ password_hash: string }>(
    `update students set
       locked_until = case when failed_logins + 1 >= $2 then now() + interval '15 minutes' end,
       failed_logins = case when failed_logins + 1 >= $2 then 0 else failed_logins + 1 end
     where id = $1 and coalesce(locked_until < now(), true) returning password_hash`,
    [id, MAX_FAILURES],
  );
  const ok = await passwordMatches(password.slice(0, 128), row?.password_hash ?? "!");
  if (id !== undefined && !row) throw new UserError("Too many wrong passwords. Try again in 15 minutes.");
  if (ok) await db.query("update students set failed_logins = 0, locked_until = null where id = $1", [id]);
  return ok;
}

export async function confirmPassword(db: Db, id: number, password: string): Promise<void> {
  if (!(await tryPassword(db, id, password))) throw new WrongGuess("That isn't your current password.");
}

/** Replaces the password and signs the person out everywhere. */
export async function changePassword(db: Db, id: number, current: string, next: string): Promise<void> {
  const [me] = await db.query<{ name: string }>("select name from students where id = $1", [id]);
  if (!me) throw new UserError("That account no longer exists.");
  checkPassword(next, me.name);
  if (current === next) throw new UserError("Choose a password that is different from the one you have now.");
  await confirmPassword(db, id, current);
  const hash = await hashPassword(next);
  await db.tx(async (q) => {
    await q.query("update students set password_hash = $2 where id = $1", [id, hash]);
    await q.query("delete from sessions where student_id = $1", [id]);
    await q.query("delete from trusted_devices where student_id = $1", [id]);
  });
}

export async function endAllSessions(db: Db, id: number): Promise<void> {
  await db.query("delete from trusted_devices where student_id = $1", [id]);
  await db.query("delete from sessions where student_id = $1", [id]);
}

export async function countSessions(db: Db, id: number): Promise<number> {
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from sessions where student_id = $1 and expires_at > now()", [id]);
  return n;
}

export async function signIn(db: Db, typedNo: string, password: string, role: Role, schoolId: number | null): Promise<Student & { email: string | null }> {
  const studentNo = normalizeStudentNo(typedNo, role);
  if (!studentNo.startsWith(ENTRANCES[role].prefix)) throw new UserError(`That isn't a ${ENTRANCES[role].noun} ID. Go back and choose your own kind of ID.`);
  const [row] = await db.query<Student & { email: string | null }>("select id, student_no, name, role, school_id, email from students where student_no = $1", [studentNo]);
  if (!(await tryPassword(db, row?.id, password)) || !row) throw new WrongGuess("That ID and password don't match.");
  // Said only after the right password, so it gives nothing away to a guesser.
  if (row.school_id !== schoolId) throw new UserError("That ID belongs to a different school. Go back and choose your own school.");
  return row;
}

// Only a hash is stored, so a leaked sessions table cannot be used to sign in.
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(db: Db, studentId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.query("delete from sessions where student_id = $1 and expires_at < now()", [studentId]);
  await db.query(
    "insert into sessions (token_hash, student_id, expires_at) values ($1, $2, now() + make_interval(days => $3))",
    [hashToken(token), studentId, SESSION_DAYS],
  );
  return token;
}

export async function studentForToken(db: Db, token: string): Promise<Me | undefined> {
  const [student] = await db.query<Me>(
    `select s.id, s.student_no, s.name, s.role, s.school_id, c.name as school, c.slug as school_slug,
       s.last_name, s.first_name, s.middle_initial, s.suffix, s.year_level, s.email, s.approval, s.review_note, exists (select 1 from card_photos f where f.student_id = s.id) as has_photo, p.short as program, p.slug as program_slug, p.level,
       coalesce(s.last_seen_at < now() - interval '30 seconds', true) as stale
     from sessions x join students s on s.id = x.student_id left join schools c on c.id = s.school_id
       left join programs p on p.id = s.program_id
     where x.token_hash = $1 and x.expires_at > now()`,
    [hashToken(token)],
  );
  return student;
}

export async function endSession(db: Db, token: string): Promise<void> {
  await db.query("delete from sessions where token_hash = $1", [hashToken(token)]);
}
