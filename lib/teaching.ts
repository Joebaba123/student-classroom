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
  studies: string;
  group_id: number | null;
  group_name: string | null;
}

export interface TaughtGroup {
  id: number;
  name: string;
  max_members: number;
  members: number;
  messages: number;
}

const newClassCode = () => `${randomCode(3)}-${randomCode(3)}`;
const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

export async function createClass(db: Db, teacherId: number, rawName: string, rawSchedule: string): Promise<number> {
  const name = tidy(rawName);
  const schedule = tidy(rawSchedule);
  if (!name || name.length > 60) throw new UserError("Enter a class name of 1 to 60 characters.");
  if (schedule.length > 60) throw new UserError("Keep the schedule under 60 characters.");
  const [teacher] = await db.query<{ name: string; school_id: number }>("select name, school_id from students where id = $1 and role = 'teacher'", [teacherId]);
  if (!teacher) throw new UserError("Only teachers can create classes.");
  for (let attempt = 0; attempt < 5; attempt++) {
    const [created] = await db.query<{ id: number }>(
      `insert into classes (code, name, teacher, schedule, teacher_id, school_id) values ($1, $2, $3, $4, $5, $6)
       on conflict (code) do nothing returning id`,
      [newClassCode(), name, teacher.name, schedule || "No schedule yet", teacherId, teacher.school_id],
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
  const [chat] = await db.query<{ messages: number }>(
    "select count(*)::int as messages from messages m join conversations v on v.id = m.conversation_id where v.class_id = $1",
    [classId],
  );
  const [roster, removed, groups] = await Promise.all([
    db.query<RosterEntry>(
      `select s.id, s.name, s.student_no, concat_ws(' · ', s.year_level, p.short) as studies, g.id as group_id, g.name as group_name
       from enrollments e join students s on s.id = e.student_id left join programs p on p.id = s.program_id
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
    // Teachers see how big a group's chat is, but not what it says.
    db.query<TaughtGroup>(
      `select g.id, g.name, g.max_members, (select count(*)::int from group_members where group_id = g.id) as members,
         (select count(*)::int from messages m join conversations v on v.id = m.conversation_id
          where v.group_id = g.id) as messages
       from groups g where g.class_id = $1 order by g.name`,
      [classId],
    ),
  ]);
  return { ...info, roster, removed, groups, messages: chat.messages };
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

/** Permanently deletes the messages in the class chat. */
export async function deleteClassChat(db: Db, teacherId: number, classId: number): Promise<void> {
  await db.tx(async (q) => {
    await requireOwner(q, teacherId, classId);
    await q.query("delete from messages where conversation_id in (select id from conversations where class_id = $1)", [classId]);
  });
}

/** Makes an empty group. Unlike a student who makes one, the teacher doesn't join it. */
export async function createClassGroup(db: Db, teacherId: number, classId: number, rawName: string, size: number): Promise<void> {
  const name = tidy(rawName);
  if (!name || name.length > 40) throw new UserError("Enter a group name of 1 to 40 characters.");
  if (!Number.isInteger(size) || size < 2 || size > 50) throw new UserError("A group can hold 2 to 50 students.");
  await db.tx(async (q) => {
    await requireOwner(q, teacherId, classId);
    const made = await q.query(
      "insert into groups (class_id, name, max_members) values ($1, $2, $3) on conflict do nothing returning id",
      [classId, name, size],
    );
    if (!made.length) throw new UserError("This class already has a group with that name.");
  });
}

/** Permanently deletes a group and its chat. Its members stay in the class. */
export async function deleteGroup(db: Db, teacherId: number, classId: number, groupId: number): Promise<void> {
  await db.tx(async (q) => {
    await requireOwner(q, teacherId, classId);
    const gone = await q.query("delete from groups where id = $1 and class_id = $2 returning id", [groupId, classId]);
    if (!gone.length) throw new UserError("That group isn't in this class.");
  });
}

/** Puts a student in a group, moving them out of any other. A groupId of 0 means no group. */
export async function setGroup(db: Db, teacherId: number, classId: number, studentId: number, groupId: number): Promise<void> {
  await db.tx(async (q) => {
    await requireOwner(q, teacherId, classId);
    const enrolled = await q.query("select 1 from enrollments where class_id = $1 and student_id = $2", [classId, studentId]);
    if (!enrolled.length) throw new UserError("That student isn't in this class.");
    if (!groupId) {
      await q.query("delete from group_members where class_id = $1 and student_id = $2", [classId, studentId]);
      return;
    }
    // The same lock that students' own joins take, so the group can't overfill.
    const [group] = await q.query<{ max_members: number }>(
      "select max_members from groups where id = $1 and class_id = $2 for update",
      [groupId, classId],
    );
    if (!group) throw new UserError("That group isn't in this class.");
    const [{ n }] = await q.query<{ n: number }>(
      "select count(*)::int as n from group_members where group_id = $1 and student_id <> $2",
      [groupId, studentId],
    );
    if (n >= group.max_members) throw new UserError("That group is full.");
    await q.query(
      `insert into group_members (class_id, student_id, group_id) values ($1, $2, $3)
       on conflict (class_id, student_id) do update set group_id = excluded.group_id`,
      [classId, studentId, groupId],
    );
  });
}
