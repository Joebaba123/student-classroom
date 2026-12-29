import { register, type Student } from "./accounts";
import type { Db, Queryable } from "./db";
import { UserError } from "./errors";
import { LEVELS, SUFFIXES } from "./levels";
import { programsAt } from "./programs";
import type { School } from "./schools";

/** What a student fills in, exactly as typed. */
export interface StudentForm { last: string; first: string; middle: string; suffix: string; program: string; year: string }

const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

/** Checks the parts of a name and puts them together: "Dela Cruz, Juan P. Jr." */
export function fullName(form: StudentForm) {
  const last = tidy(form.last);
  const first = tidy(form.first);
  const middle = form.middle.replace(/[\s.]/g, "").toUpperCase();
  const suffix = form.suffix;
  if (!last) throw new UserError("Enter your last name.");
  if (!first) throw new UserError("Enter your first name.");
  if (middle && !/^\p{L}$/u.test(middle)) throw new UserError("The middle initial is one letter. Leave it empty if you don't have one.");
  if (suffix && !SUFFIXES.includes(suffix)) throw new UserError("Choose a suffix from the list.");
  const name = `${last}, ${[first, middle && `${middle}.`, suffix].filter(Boolean).join(" ")}`;
  if (name.length > 60) throw new UserError("That name is too long. Keep it under 60 characters in all.");
  return { last, first, middle: middle || null, suffix: suffix || null, name };
}

/** Checks a course and year against what the school offers. A school that lists nothing yet asks for nothing. */
async function checkStudies(q: Queryable, schoolId: number, form: StudentForm) {
  const offered = await programsAt(q, schoolId);
  if (!offered.length) return { program: null, year: null };
  const program = offered.find((p) => p.slug === form.program);
  if (!program) throw new UserError("Choose what you study from the list.");
  if (!LEVELS[program.level].years.includes(form.year)) throw new UserError("Choose your year or grade level.");
  return { program: program.id, year: form.year };
}

const SAVE = `update students set last_name = $2, first_name = $3, middle_initial = $4, suffix = $5, name = $6, year_level = $7, program_id = $8 where id = $1`;

/** Gives a student an ID right away. They need no code. */
export async function signUpStudent(db: Db, school: School | undefined, form: StudentForm, password: string): Promise<Student> {
  if (!school) throw new UserError("Choose your school first.");
  const n = fullName(form);
  return db.tx(async (q) => {
    const s = await checkStudies(q, school.id, form);
    const student = await register(q, n.name, password, "student", school.id);
    await q.query(SAVE, [student.id, n.last, n.first, n.middle, n.suffix, n.name, s.year, s.program]);
    return student;
  });
}

/** Changes a student's year and course. Their name can be set only once, by students from before names had parts. */
export async function updateStudent(db: Db, studentId: number, form: StudentForm): Promise<void> {
  await db.tx(async (q) => {
    const [me] = await q.query<{ school_id: number; last_name: string | null }>(
      "select school_id, last_name from students where id = $1 and role = 'student' for update", [studentId],
    );
    if (!me) throw new UserError("Only students have these details.");
    const s = await checkStudies(q, me.school_id, form);
    if (me.last_name) {
      await q.query("update students set year_level = $2, program_id = $3 where id = $1", [studentId, s.year, s.program]);
      return;
    }
    const n = fullName(form);
    await q.query(SAVE, [studentId, n.last, n.first, n.middle, n.suffix, n.name, s.year, s.program]);
  });
}
