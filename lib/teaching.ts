import { randomCode } from "./accounts";
import type { Db, Queryable } from "./db";
import { UserError } from "./errors";

export interface TaughtClass {
  id: number;
  name: string;
  schedule: string;
  code: string;
  students: number;
}
export interface RosterEntry {
  id: number;
  name: string;
  student_no: string;
  group_name: string | null;
}

const newClassCode = () => `${randomCode(3)}-${randomCode(3)}`;
const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

export async function createClass(db: Db, teacherId: number, rawName: string, rawSchedule: string): Promise<number> {
  const name = tidy(rawName);
  const schedule = tidy(rawSchedule);
  if (!name || name.length > 60) throw new UserError("Enter a class name of 1 to 60 characters.");
  if (schedule.length > 60) throw new UserError("Keep the schedule under 60 characters.");
  const [teacher] = await db.query<{ name: string }>("select name from students where id = $1 and role = 'teacher'", [teacherId]);
  if (!teacher) throw new UserError("Only teachers can create classes.");
  for (let attempt = 0; attempt < 5; attempt++) {
    const [created] = await db.query<{ id: number }>(
      `insert into classes (code, name, teacher, schedule, teacher_id) values ($1, $2, $3, $4, $5)
       on conflict (code) do nothing returning id`,
      [newClassCode(), name, teacher.name, schedule || "No schedule yet", teacherId],
    );
    if (created) return created.id;
  }
  throw new Error("Could not find an unused class code.");
}

export function listTaught(db: Db, teacherId: number): Promise<TaughtClass[]> {
  return db.query<TaughtClass>(
    `select id, name, schedule, code, (select count(*)::int from enrollments where class_id = c.id) as students
     from classes c where teacher_id = $1 order by name, id`,
    [teacherId],
  );
}

/** Undefined unless this teacher owns the class. */
export async function getTaught(db: Db, teacherId: number, classId: number) {
  const [info] = await db.query<Omit<TaughtClass, "students">>(
    "select id, name, schedule, code from classes where id = $1 and teacher_id = $2",
    [classId, teacherId],
  );
  if (!info) return undefined;
  const [roster, removed] = await Promise.all([
    db.query<RosterEntry>(
      `select s.id, s.name, s.student_no, g.name as group_name
       from enrollments e join students s on s.id = e.student_id
       left join group_members m on m.class_id = e.class_id and m.student_id = s.id
       left join groups g on g.id = m.group_id
       where e.class_id = $1 order by s.name, s.id`,
      [classId],
    ),
    db.query<{ id: number; name: string; student_no: string }>(
      `select s.id, s.name, s.student_no from class_removals r join students s on s.id = r.student_id
       where r.class_id = $1 order by s.name, s.id`,
      [classId],
    ),
  ]);
  return { ...info, roster, removed };
}

/** Also locks the class, so that a removal and a join can't cross. */
async function requireOwner(q: Queryable, teacherId: number, classId: number) {
  const rows = await q.query("select 1 from classes where id = $1 and teacher_id = $2 for update", [classId, teacherId]);
  if (!rows.length) throw new UserError("You don't teach that class.");
}

export async function removeStudent(db: Db, teacherId: number, classId: number, studentId: number): Promise<void> {
  await db.tx(async (q) => {
    await requireOwner(q, teacherId, classId);
    // Deleting the enrollment also takes the student out of their group.
    const gone = await q.query(
      "delete from enrollments where class_id = $1 and student_id = $2 returning student_id",
      [classId, studentId],
    );
    if (!gone.length) throw new UserError("That student isn't in this class.");
    await q.query("insert into class_removals (class_id, student_id) values ($1, $2) on conflict do nothing", [classId, studentId]);
  });
}

/** Lets a removed student join again. They still have to enter the code. */
export async function allowBack(db: Db, teacherId: number, classId: number, studentId: number): Promise<void> {
  await db.tx(async (q) => {
    await requireOwner(q, teacherId, classId);
    await q.query("delete from class_removals where class_id = $1 and student_id = $2", [classId, studentId]);
  });
}

/** Replaces the class code. Students already in the class stay. */
export async function changeCode(db: Db, teacherId: number, classId: number): Promise<void> {
  const changed = await db.query("update classes set code = $3 where id = $1 and teacher_id = $2 returning id", [
    classId, teacherId, newClassCode(),
  ]);
  if (!changed.length) throw new UserError("You don't teach that class.");
}
