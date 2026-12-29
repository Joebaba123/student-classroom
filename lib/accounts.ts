import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import type { Db, Queryable } from "./db";
import { UserError } from "./errors";
import type { Level } from "./levels";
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

async function hashPassword(password: string): Promise<string> {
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
  if (password.length < 8 || password.length > 128)
    throw new UserError("Use a password of 8 to 128 characters.");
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

export async function signIn(db: Db, typedNo: string, password: string, role: Role, schoolId: number | null): Promise<Student> {
  const studentNo = normalizeStudentNo(typedNo, role);
  if (!studentNo.startsWith(ENTRANCES[role].prefix)) throw new UserError(`That isn't a ${ENTRANCES[role].noun} ID. Go back and choose your own kind of ID.`);
  const [row] = await db.query<Student & { password_hash: string; locked: boolean }>(
    `select id, student_no, name, role, school_id, password_hash, coalesce(locked_until > now(), false) as locked
     from students where student_no = $1`,
    [studentNo],
  );
  const ok = await passwordMatches(password.slice(0, 128), row?.password_hash ?? "!");
  if (row?.locked) throw new UserError("Too many wrong passwords. Try again in 15 minutes.");
  if (!row || !ok) {
    if (row)
      await db.query(
        `update students set
           locked_until = case when failed_logins + 1 >= $2 then now() + interval '15 minutes' end,
           failed_logins = case when failed_logins + 1 >= $2 then 0 else failed_logins + 1 end
         where id = $1`,
        [row.id, MAX_FAILURES],
      );
    throw new UserError("That ID and password don't match.");
  }
  // Said only after the right password, so it gives nothing away to a guesser.
  if (row.school_id !== schoolId) throw new UserError("That ID belongs to a different school. Go back and choose your own school.");
  await db.query("update students set failed_logins = 0, locked_until = null where id = $1", [row.id]);
  return { id: row.id, student_no: row.student_no, name: row.name, role: row.role, school_id: row.school_id };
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
       s.last_name, s.first_name, s.middle_initial, s.suffix, s.year_level, p.short as program, p.slug as program_slug, p.level,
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
