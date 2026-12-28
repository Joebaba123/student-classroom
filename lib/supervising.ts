import type { Db, Queryable } from "./db";
import { UserError } from "./errors";

export interface Person {
  id: number;
  name: string;
  student_no: string;
  joined: Date;
  classes: string[];
}
export interface SchoolClass {
  id: number;
  name: string;
  code: string;
  teacher: string;
  students: string[];
}

/** The most rows shown per list. Search finds the rest. */
export const LIST_LIMIT = 100;

async function requirePrincipal(q: Queryable, principalId: number) {
  const rows = await q.query("select 1 from students where id = $1 and role = 'principal'", [principalId]);
  if (!rows.length) throw new UserError("Only the principal can do that.");
}

/** Everyone and every class on the site, or those whose name, ID, teacher or code contains `search`. */
export async function overview(db: Db, principalId: number, search = "") {
  await requirePrincipal(db, principalId);
  const match = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const [[totals], teachers, students, classes] = await Promise.all([
    db.query<{ teachers: number; students: number; classes: number }>(
      `select (select count(*)::int from students where role = 'teacher') as teachers,
         (select count(*)::int from students where role = 'student') as students,
         (select count(*)::int from classes) as classes`,
    ),
    db.query<Person>(
      `select s.id, s.name, s.student_no, s.created_at as joined,
         array(select c.name from classes c where c.teacher_id = s.id order by c.name) as classes
       from students s where s.role = 'teacher' and (s.name ilike $1 or s.student_no ilike $1)
       order by s.created_at desc, s.id desc limit $2`,
      [match, LIST_LIMIT],
    ),
    db.query<Person>(
      `select s.id, s.name, s.student_no, s.created_at as joined,
         array(select c.name from enrollments e join classes c on c.id = e.class_id
           where e.student_id = s.id order by c.name) as classes
       from students s where s.role = 'student' and (s.name ilike $1 or s.student_no ilike $1)
       order by s.created_at desc, s.id desc limit $2`,
      [match, LIST_LIMIT],
    ),
    db.query<SchoolClass>(
      `select c.id, c.name, c.code, c.teacher,
         array(select s.name from enrollments e join students s on s.id = e.student_id
           where e.class_id = c.id order by s.name) as students
       from classes c where c.name ilike $1 or c.teacher ilike $1 or c.code ilike $1
       order by c.name, c.id limit $2`,
      [match, LIST_LIMIT],
    ),
  ]);
  return { totals, teachers, students, classes };
}

/**
 * Permanently deletes a teacher or student, with every message they sent. A
 * teacher's classes go too. Principals can't be deleted here.
 */
export async function deleteAccount(db: Db, principalId: number, accountId: number): Promise<void> {
  await db.tx(async (q) => {
    await requirePrincipal(q, principalId);
    const found = await q.query("select 1 from students where id = $1 and role <> 'principal' for update", [accountId]);
    if (!found.length) throw new UserError("That account no longer exists.");
    await q.query("delete from classes where teacher_id = $1", [accountId]);
    await q.query("delete from students where id = $1", [accountId]);
  });
}

/** Permanently deletes a class with its groups and chats. Its teacher and students keep their accounts. */
export async function deleteClass(db: Db, principalId: number, classId: number): Promise<void> {
  await db.tx(async (q) => {
    await requirePrincipal(q, principalId);
    const gone = await q.query("delete from classes where id = $1 returning id", [classId]);
    if (!gone.length) throw new UserError("That class no longer exists.");
  });
}
