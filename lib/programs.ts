import type { Db, Queryable } from "./db";
import { UserError } from "./errors";
import type { Level, Program } from "./levels";
import type { School } from "./schools";
import { requireSupervisor } from "./supervising";

const COLUMNS = "p.id, p.level, p.slug, p.short, p.name, p.field";

/** Courses or strands that at least one school offers, with how many do. */
export function listOffered(db: Db, level: Level): Promise<(Program & { schools: number })[]> {
  return db.query(
    `select ${COLUMNS}, count(*)::int as schools from programs p join school_programs o on o.program_id = p.id
     where p.level = $1 group by p.id order by p.field, p.name`,
    [level],
  );
}

export async function findProgram(db: Queryable, slug: string): Promise<Program | undefined> {
  const [program] = await db.query<Program>(`select ${COLUMNS} from programs p where p.slug = $1`, [slug]);
  return program;
}

export function schoolsOffering(db: Db, programId: number): Promise<School[]> {
  return db.query<School>(
    `select s.id, s.slug, s.name from schools s join school_programs o on o.school_id = s.id
     where o.program_id = $1 order by lower(s.name)`,
    [programId],
  );
}

/** What one school offers. */
export function programsAt(db: Queryable, schoolId: number): Promise<Program[]> {
  return db.query<Program>(
    `select ${COLUMNS} from programs p join school_programs o on o.program_id = p.id
     where o.school_id = $1 order by p.level, p.field, p.name`,
    [schoolId],
  );
}

export function allPrograms(db: Db): Promise<Program[]> {
  return db.query<Program>(`select ${COLUMNS} from programs p order by p.field, p.name`);
}

/** Replaces what a school offers. Students already in a course that is taken off keep it. */
export async function setPrograms(db: Db, supervisorId: number, schoolId: number, ids: number[]): Promise<void> {
  await db.tx(async (q) => {
    await requireSupervisor(q, supervisorId, schoolId);
    if (!(await q.query("select 1 from schools where id = $1 for update", [schoolId])).length) throw new UserError("That school no longer exists.");
    await q.query("delete from school_programs where school_id = $1", [schoolId]);
    await q.query("insert into school_programs (school_id, program_id) select $1, id from programs where id = any($2::int[])", [schoolId, ids]);
  });
}
