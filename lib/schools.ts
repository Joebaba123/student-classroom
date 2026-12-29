import { isAdminCode, randomCode, register, type Role, type Student } from "./accounts";
import type { Db, Queryable } from "./db";
import { UserError, WrongGuess } from "./errors";
import { requireSupervisor } from "./supervising";

export interface School {
  id: number;
  slug: string;
  name: string;
}
export interface Invite {
  id: number;
  code: string;
  /** Who it is for, on codes from when that was typed in. */
  label: string | null;
  made: Date;
}

const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

export function listSchools(db: Db): Promise<School[]> {
  return db.query<School>("select id, slug, name from schools order by lower(name)");
}

export async function findSchool(db: Queryable, slug: string): Promise<School | undefined> {
  const [school] = await db.query<School>("select id, slug, name from schools where slug = $1", [slug]);
  return school;
}

/** Undefined unless this person supervises that school. */
export async function supervisedSchool(db: Db, supervisorId: number, schoolId: number): Promise<School | undefined> {
  const [school] = await db.query<School>("select id, slug, name from schools where id = $1", [schoolId]);
  if (school) await requireSupervisor(db, supervisorId, schoolId);
  return school;
}

async function requireAdmin(q: Queryable, id: number) {
  if ((await requireSupervisor(q, id, null)) !== "admin") throw new UserError("Only the super admin can do that.");
}

function schoolName(raw: string): string {
  const name = tidy(raw);
  if (!name || name.length > 80) throw new UserError("Enter a school name of 1 to 80 characters.");
  return name;
}

// Compared here because databases disagree about capitals such as Ñ.
async function requireFreeName(q: Queryable, name: string, exceptId = 0) {
  const others = await q.query<{ name: string }>("select name from schools where id <> $1", [exceptId]);
  if (others.some((s) => s.name.toLowerCase() === name.toLowerCase())) throw new UserError("There is already a school with that name.");
}

/** Adds a school with a first principal code. */
export async function addSchool(db: Db, adminId: number, rawName: string): Promise<School> {
  const name = schoolName(rawName);
  const base = name.normalize("NFD").toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/[\s-]+/g, "-").replace(/^-|-$/g, "") || "school";
  return db.tx(async (q) => {
    await requireAdmin(q, adminId);
    await requireFreeName(q, name);
    for (const slug of [base, `${base}-${randomCode(4).toLowerCase()}`]) {
      const [school] = await q.query<School>(
        "insert into schools (slug, name) values ($1, $2) on conflict do nothing returning id, slug, name",
        [slug, name],
      );
      if (!school) continue;
      await insertInvite(q, school.id, "principal");
      return school;
    }
    throw new UserError("There is already a school with that name.");
  });
}

/** Changes the name people see. Its link stays the same. */
export async function renameSchool(db: Db, adminId: number, schoolId: number, rawName: string): Promise<void> {
  const name = schoolName(rawName);
  await db.tx(async (q) => {
    await requireAdmin(q, adminId);
    await requireFreeName(q, name, schoolId);
    await q.query("update schools set name = $2 where id = $1", [schoolId, name]);
  });
}

/** Permanently deletes a school with everyone and everything in it. The name must be typed to confirm. */
export async function deleteSchool(db: Db, adminId: number, schoolId: number, typedName: string): Promise<string> {
  return db.tx(async (q) => {
    await requireAdmin(q, adminId);
    const [school] = await q.query<School>("select id, slug, name from schools where id = $1 for update", [schoolId]);
    if (!school) throw new UserError("That school no longer exists.");
    if (tidy(typedName).toLowerCase() !== school.name.toLowerCase()) throw new UserError("That isn't this school's name, so nothing was deleted.");
    await q.query("delete from classes where school_id = $1", [schoolId]);
    await q.query("delete from students where school_id = $1", [schoolId]);
    await q.query("delete from schools where id = $1", [schoolId]);
    return school.name;
  });
}

async function insertInvite(q: Queryable, schoolId: number, role: "teacher" | "principal"): Promise<string> {
  const parts = role === "principal" ? 3 : 2;
  const code = Array.from({ length: parts }, () => randomCode(4)).join("-");
  await q.query("insert into invites (school_id, role, code, label) values ($1, $2, $3, $4)", [schoolId, role, code, role]);
  return code;
}

/** Unused codes a school can have at once, so that a stuck button can't fill the page. */
const MAX_OPEN = 100;

/** Makes a random code that lets one person sign up. Principals make them for teachers, the super admin for principals too. */
export async function createInvite(db: Db, supervisorId: number, schoolId: number, role: "teacher" | "principal"): Promise<string> {
  return db.tx(async (q) => {
    if (role === "principal") await requireAdmin(q, supervisorId);
    else await requireSupervisor(q, supervisorId, schoolId);
    if (!(await q.query("select 1 from schools where id = $1", [schoolId])).length) throw new UserError("That school no longer exists.");
    const [{ n }] = await q.query<{ n: number }>(
      "select count(*)::int as n from invites where school_id = $1 and role = $2 and used_at is null", [schoolId, role],
    );
    if (n >= MAX_OPEN) throw new UserError(`There are already ${MAX_OPEN} unused codes. Use or cancel some first.`);
    return insertInvite(q, schoolId, role);
  });
}

/** Codes nobody has used yet. */
export async function openInvites(db: Db, supervisorId: number, schoolId: number, role: "teacher" | "principal"): Promise<Invite[]> {
  if (role === "principal") await requireAdmin(db, supervisorId);
  else await requireSupervisor(db, supervisorId, schoolId);
  return db.query<Invite>(
    "select id, code, nullif(lower(label), role) as label, created_at as made from invites where school_id = $1 and role = $2 and used_at is null order by id desc",
    [schoolId, role],
  );
}

export async function cancelInvite(db: Db, supervisorId: number, inviteId: number): Promise<void> {
  await db.tx(async (q) => {
    const [invite] = await q.query<{ school_id: number; role: string }>(
      "select school_id, role from invites where id = $1 and used_at is null for update", [inviteId],
    );
    if (!invite) throw new UserError("That code was already used or cancelled.");
    if (invite.role === "principal") await requireAdmin(q, supervisorId);
    else await requireSupervisor(q, supervisorId, invite.school_id);
    await q.query("delete from invites where id = $1", [inviteId]);
  });
}

/** The code typed at sign-up wasn't right. A separate kind, so that repeated guesses can be noticed. */
export class WrongCode extends WrongGuess {}

/** Signs up staff, who need a code made for them. Students sign up in lib/students.ts. */
export async function signUp(db: Db, role: Exclude<Role, "student">, school: School | undefined, name: string, password: string, typedCode: string): Promise<Student> {
  if (role === "admin") {
    if (!isAdminCode(typedCode)) throw new WrongCode("That isn't the super admin code.");
    return register(db, name, password, role, null);
  }
  if (!school) throw new UserError("Choose your school first.");
  const code = typedCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return db.tx(async (q) => {
    // The lock means two people can't use the same code at once. If the name or
    // password is refused, the code stays unused.
    const [invite] = await q.query<{ id: number }>(
      "select id from invites where replace(code, '-', '') = $1 and school_id = $2 and role = $3 and used_at is null for update",
      [code, school.id, role],
    );
    if (!invite)
      throw new WrongCode(
        role === "teacher"
          ? "That code doesn't work. Each code works once, so ask your principal for your own."
          : "That code doesn't work. Each code works once, so ask the super admin for a new one.",
      );
    const person = await register(q, name, password, role, school.id);
    await q.query("update students set approval = 'photos' where id = $1", [person.id]);
    await q.query("update invites set used_at = now() where id = $1", [invite.id]);
    return person;
  });
}
