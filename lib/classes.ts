import type { Db, Queryable } from "./db";
import { UserError, WrongGuess } from "./errors";

export interface ClassInfo {
  id: number;
  name: string;
  teacher: string;
  schedule: string;
}
export interface ClassCard extends ClassInfo {
  classmates: number;
  group_name: string | null;
}
export interface Group {
  id: number;
  name: string;
  max_members: number;
  members: { id: number; name: string }[];
}

export async function joinClass(db: Db, studentId: number, rawCode: string): Promise<ClassInfo> {
  const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return db.tx(async (q) => {
    // The lock makes a join and a teacher's removal of the same student take turns.
    const [cls] = await q.query<ClassInfo>(
      `select id, name, teacher, schedule from classes
       where replace(code, '-', '') = $1 and school_id = (select school_id from students where id = $2) for share`,
      [code, studentId],
    );
    if (!cls) throw new WrongGuess("No class at your school uses that code. Check it with your teacher.");
    const [who] = await q.query<{ role: string; removed: boolean }>(
      `select role, exists (select 1 from class_removals where class_id = $1 and student_id = $2) as removed
       from students where id = $2`,
      [cls.id, studentId],
    );
    if (who.role !== "student") throw new UserError("Only students can join a class with a code.");
    if (who.removed) throw new UserError(`Your teacher removed you from ${cls.name}. Ask them to let you back in.`);
    const added = await q.query(
      "insert into enrollments (class_id, student_id) values ($1, $2) on conflict do nothing returning class_id",
      [cls.id, studentId],
    );
    if (!added.length) throw new UserError(`You're already in ${cls.name}.`);
    return cls;
  });
}

export function listClasses(db: Db, studentId: number): Promise<ClassCard[]> {
  return db.query<ClassCard>(
    `select c.id, c.name, c.teacher, c.schedule, g.name as group_name,
       (select count(*)::int - 1 from enrollments where class_id = c.id) as classmates
     from enrollments e
     join classes c on c.id = e.class_id
     left join group_members m on m.class_id = c.id and m.student_id = e.student_id
     left join groups g on g.id = m.group_id
     where e.student_id = $1 order by c.name`,
    [studentId],
  );
}

/** Undefined when the class doesn't exist or the student isn't in it. */
export async function getClass(db: Db, studentId: number, classId: number) {
  const [info] = await db.query<ClassInfo & { teacher_id: number | null }>(
    `select c.id, c.name, c.teacher, c.schedule, c.teacher_id from classes c
     join enrollments e on e.class_id = c.id and e.student_id = $2 where c.id = $1`,
    [classId, studentId],
  );
  if (!info) return undefined;
  const [classmates, groups] = await Promise.all([
    db.query<{ id: number; name: string }>(
      `select s.id, s.name from enrollments e join students s on s.id = e.student_id
       where e.class_id = $1 and s.id <> $2 order by s.name, s.id`,
      [classId, studentId],
    ),
    db.query<Group>(
      `select g.id, g.name, g.max_members,
         coalesce(json_agg(json_build_object('id', s.id, 'name', s.name) order by s.name)
           filter (where s.id is not null), '[]') as members
       from groups g
       left join group_members m on m.group_id = g.id
       left join students s on s.id = m.student_id
       where g.class_id = $1 group by g.id order by g.name`,
      [classId],
    ),
  ]);
  return { ...info, classmates, groups };
}

async function addMember(q: Queryable, classId: number, studentId: number, groupId: number) {
  const added = await q.query(
    "insert into group_members (class_id, student_id, group_id) values ($1, $2, $3) on conflict do nothing returning group_id",
    [classId, studentId, groupId],
  );
  if (!added.length) throw new UserError("You're already in a group for this class. Leave it first.");
}

async function requireEnrolled(q: Queryable, classId: number, studentId: number) {
  const rows = await q.query("select 1 from enrollments where class_id = $1 and student_id = $2", [classId, studentId]);
  if (!rows.length) throw new UserError("Join the class first.");
}

export async function createGroup(db: Db, studentId: number, classId: number, rawName: string): Promise<number> {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name || name.length > 40) throw new UserError("Enter a group name of 1 to 40 characters.");
  return db.tx(async (q) => {
    await requireEnrolled(q, classId, studentId);
    const [group] = await q.query<{ id: number }>(
      "insert into groups (class_id, name) values ($1, $2) on conflict do nothing returning id",
      [classId, name],
    );
    if (!group) throw new UserError("This class already has a group with that name.");
    await addMember(q, classId, studentId, group.id);
    return group.id;
  });
}

export async function joinGroup(db: Db, studentId: number, groupId: number): Promise<void> {
  await db.tx(async (q) => {
    // The lock makes simultaneous joins take turns, so a group can't overfill.
    const [group] = await q.query<{ class_id: number; max_members: number }>(
      "select class_id, max_members from groups where id = $1 for update",
      [groupId],
    );
    if (!group) throw new UserError("That group no longer exists.");
    await requireEnrolled(q, group.class_id, studentId);
    const [{ n }] = await q.query<{ n: number }>(
      "select count(*)::int as n from group_members where group_id = $1",
      [groupId],
    );
    if (n >= group.max_members) throw new UserError("That group is full.");
    await addMember(q, group.class_id, studentId, groupId);
  });
}

export async function leaveGroup(db: Db, studentId: number, groupId: number): Promise<void> {
  await db.query("delete from group_members where group_id = $1 and student_id = $2", [groupId, studentId]);
}
