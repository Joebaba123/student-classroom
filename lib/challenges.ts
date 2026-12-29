import { createHash, randomBytes, randomInt } from "node:crypto";
import { hashPassword, type Role } from "./accounts";
import type { Db } from "./db";
import { UserError, WrongGuess } from "./errors";
import { limited } from "./limits";
import { cleanEmail, testCode } from "./mail";
import { checkPassword } from "./passwords";

export type Purpose = "email" | "sign-in" | "reset";
type Next = "welcome" | "dashboard" | "security";
export interface Challenge {
  purpose: Purpose;
  next: Next;
  /** Where the code goes. Null until the person types it, or when a reset has nobody to send to. */
  email: string | null;
  student: { id: number; role: Role; student_no: string; name: string; school_id: number | null; school_slug: string | null } | null;
}

export const TRUST_DAYS = 30;
export const CHALLENGE_MINUTES = 30;
const CODE_MINUTES = 10;
const MAX_TRIES = 5;

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const EXPIRED = "This took too long. Go back and start again.";

/** Starts a step that needs a code. The browser keeps the token it returns. */
export async function startChallenge(db: Db, c: { studentId: number | null; purpose: Purpose; next: Next; email: string | null }): Promise<string> {
  const token = newToken();
  await db.query("delete from challenges where expires_at < now()");
  await db.query(
    "insert into challenges (token_hash, student_id, purpose, next, email, expires_at) values ($1, $2, $3, $4, $5, now() + make_interval(mins => $6))",
    [hash(token), c.studentId, c.purpose, c.next, c.email, CHALLENGE_MINUTES],
  );
  return token;
}

/** Starts a password reset. An ID that doesn't exist, or has no email, gets one that can't succeed. */
export async function startReset(db: Db, studentNo: string, role: Role, schoolId: number | null): Promise<string> {
  const [who] = await db.query<{ id: number; email: string }>(
    "select id, email from students where student_no = $1 and role = $2 and school_id is not distinct from $3 and email is not null", [studentNo, role, schoolId],
  );
  return startChallenge(db, { studentId: who?.id ?? null, purpose: "reset", next: "dashboard", email: who?.email ?? null });
}

export async function getChallenge(db: Db, token: string): Promise<Challenge | undefined> {
  const [row] = await db.query<Omit<Challenge, "student"> & NonNullable<Challenge["student"]>>(
    `select c.purpose, c.next, c.email, s.id, s.role, s.student_no, s.name, s.school_id, o.slug as school_slug
     from challenges c left join students s on s.id = c.student_id left join schools o on o.id = s.school_id
     where c.token_hash = $1 and c.expires_at > now()`,
    [hash(token)],
  );
  if (!row) return undefined;
  const { purpose, next, email, ...student } = row;
  return { purpose, next, email, student: student.id ? student : null };
}

/** Says which address to confirm. Undefined goes back to asking. */
export async function setEmail(db: Db, token: string, raw?: string): Promise<void> {
  const email = raw === undefined ? null : cleanEmail(raw);
  const done = await db.query(
    "update challenges set email = $2, code_hash = null where token_hash = $1 and purpose = 'email' and expires_at > now() returning 1", [hash(token), email],
  );
  if (!done.length) throw new UserError(EXPIRED);
}

/** Makes a new code and passes it to `send`. An older one stops working. */
export async function issueCode(db: Db, token: string, send: (to: string, code: string, purpose: Purpose) => Promise<void>): Promise<void> {
  const c = await getChallenge(db, token);
  if (!c) throw new UserError(EXPIRED);
  if (!c.student || !c.email) return;
  const { student, email } = c;
  // Limited per person and per address, so that nobody's inbox can be flooded. Each
  // purpose counts apart, so that a stranger asking for resets can't use up sign-in codes.
  await limited(db, "mail", `${c.purpose} person ${student.id}`, () => limited(db, "mail", `${c.purpose} address ${email}`, async () => {
    const code = testCode(email) ?? String(randomInt(1_000_000)).padStart(6, "0");
    await db.query(
      "update challenges set code_hash = $2, tries = 0, code_expires_at = now() + make_interval(mins => $3) where token_hash = $1",
      [hash(token), hash(token + code), CODE_MINUTES],
    );
    await send(email, code, c.purpose);
  }));
}

/**
 * Finishes the step if the code is right. A confirmed address is saved, and
 * `newPassword` replaces the password in a reset. Returns the address it replaced.
 */
export async function finishChallenge(db: Db, token: string, typed: string, newPassword = ""): Promise<Challenge & { oldEmail: string | null }> {
  const c = await getChallenge(db, token);
  if (!c) throw new UserError(EXPIRED);
  // Checked first, so that a weak password doesn't use up the code.
  if (c.purpose === "reset") checkPassword(newPassword, c.student?.name ?? "");
  // The try is counted before checking, so that many at once can't get past the limit.
  const [row] = await db.query<{ code_hash: string | null; fresh: boolean }>(
    "update challenges set tries = tries + 1 where token_hash = $1 and tries < $2 returning code_hash, coalesce(code_expires_at > now(), false) as fresh",
    [hash(token), MAX_TRIES],
  );
  if (!row) throw new UserError("Too many wrong codes. Ask for a new code.");
  if (!c.student || !row.fresh || row.code_hash !== hash(token + typed.replace(/\D/g, "")))
    throw new WrongGuess("That code is wrong or too old. Check the newest email, or ask for a new code.");
  const { id } = c.student;
  const password = c.purpose === "reset" ? await hashPassword(newPassword) : null;
  return db.tx(async (q) => {
    // Only one request can take the challenge, so a code works once.
    const taken = await q.query("delete from challenges where token_hash = $1 and code_hash = $2 returning 1", [hash(token), row.code_hash]);
    if (!taken.length) throw new UserError(EXPIRED);
    const [{ email: oldEmail }] = await q.query<{ email: string | null }>("select email from students where id = $1 for update", [id]);
    if (c.purpose === "email") await q.query("update students set email = $2 where id = $1", [id, c.email]);
    if (password) {
      await q.query("update students set password_hash = $2, failed_logins = 0, locked_until = null where id = $1", [id, password]);
      await q.query("delete from sessions where student_id = $1", [id]);
      await q.query("delete from trusted_devices where student_id = $1", [id]);
    }
    return { ...c, oldEmail };
  });
}

/** Lets one browser skip the code for a while. */
export async function trustDevice(db: Db, studentId: number): Promise<string> {
  const token = newToken();
  await db.query("delete from trusted_devices where expires_at < now()");
  await db.query("insert into trusted_devices (token_hash, student_id, expires_at) values ($1, $2, now() + make_interval(days => $3))", [hash(token), studentId, TRUST_DAYS]);
  return token;
}

export async function isTrusted(db: Db, studentId: number, token: string): Promise<boolean> {
  return (await db.query("select 1 from trusted_devices where token_hash = $1 and student_id = $2 and expires_at > now()", [hash(token), studentId])).length > 0;
}
