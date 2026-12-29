import type { Db, Queryable } from "./db";
import { UserError } from "./errors";

export interface Person {
  id: number;
  name: string;
  student_no: string;
  joined: Date;
  classes: string[];
  studies: string;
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

/** A principal supervises their own school. The super admin supervises all of them. */
export async function requireSupervisor(q: Queryable, id: number, schoolId: number | null): Promise<"principal" | "admin"> {
  const [who] = await q.query<{ role: "principal" | "admin" }>(
    "select role from students where id = $1 and approval = 'approved' and (role = 'admin' or (role = 'principal' and school_id = $2))",
    [id, schoolId],
  );
  if (!who) throw new UserError("Only the principal can do that.");
  return who.role;
}

/** Everyone and every class in a school, or those whose name, ID, teacher or code contains `search`. */
export async function overview(db: Db, supervisorId: number, schoolId: number, search = "") {
  await requireSupervisor(db, supervisorId, schoolId);
  const match = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const people = (role: string) =>
    db.query<Person>(
      `select s.id, s.name, s.student_no, s.created_at as joined,
         concat_ws(' · ', s.year_level, p.short) as studies,
         case when s.role = 'teacher' then array(select c.name from classes c where c.teacher_id = s.id order by c.name)
           else array(select c.name from enrollments e join classes c on c.id = e.class_id
             where e.student_id = s.id order by c.name) end as classes
       from students s left join programs p on p.id = s.program_id where s.school_id = $3 and s.role = $4 and s.approval = 'approved' and (s.name ilike $1 or s.student_no ilike $1)
       order by s.created_at desc, s.id desc limit $2`,
      [match, LIST_LIMIT, schoolId, role],
    );
  const [[totals], principals, teachers, students, classes] = await Promise.all([
    db.query<{ teachers: number; students: number; classes: number }>(
      `select (select count(*)::int from students where school_id = $1 and role = 'teacher' and approval = 'approved') as teachers,
         (select count(*)::int from students where school_id = $1 and role = 'student') as students,
         (select count(*)::int from classes where school_id = $1) as classes`,
      [schoolId],
    ),
    people("principal"),
    people("teacher"),
    people("student"),
    db.query<SchoolClass>(
      `select c.id, c.name, c.code, c.teacher,
         array(select s.name from enrollments e join students s on s.id = e.student_id
           where e.class_id = c.id order by s.name) as students
       from classes c where c.school_id = $3 and (c.name ilike $1 or c.teacher ilike $1 or c.code ilike $1)
       order by c.name, c.id limit $2`,
      [match, LIST_LIMIT, schoolId],
    ),
  ]);
  return { totals, principals, teachers, students, classes };
}

/**
 * Permanently deletes an account, with every message it sent. A teacher's
 * classes go too. Only the super admin can delete a principal, and nobody can
 * delete a super admin here.
 */
export async function deleteAccount(db: Db, supervisorId: number, accountId: number): Promise<string> {
  return db.tx(async (q) => {
    const [found] = await q.query<{ name: string; student_no: string; role: string; school_id: number | null }>(
      "select name, student_no, role, school_id from students where id = $1 for update",
      [accountId],
    );
    const as = await requireSupervisor(q, supervisorId, found?.school_id ?? null);
    if (!found || found.role === "admin" || (found.role === "principal" && as !== "admin"))
      throw new UserError("That account no longer exists.");
    await q.query("delete from classes where teacher_id = $1", [accountId]);
    await q.query("delete from students where id = $1", [accountId]);
    return `${found.name} (${found.student_no})`;
  });
}

/** Permanently deletes a class with its groups and chats. Its teacher and students keep their accounts. */
export async function deleteClass(db: Db, supervisorId: number, classId: number): Promise<string> {
  return db.tx(async (q) => {
    const [found] = await q.query<{ name: string; school_id: number }>("select name, school_id from classes where id = $1 for update", [classId]);
    await requireSupervisor(q, supervisorId, found?.school_id ?? null);
    if (!found) throw new UserError("That class no longer exists.");
    await q.query("delete from classes where id = $1", [classId]);
    return found.name;
  });
}
