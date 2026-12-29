import { afterAll, beforeAll, expect, test } from "vitest";
import { createSession, studentForToken } from "../lib/accounts";
import { isBigEmoji } from "../lib/chatkit";
import type { Db } from "../lib/db";
import { introduction, studies } from "../lib/levels";
import { allPrograms, findProgram, listOffered, programsAt, schoolsOffering, setPrograms } from "../lib/programs";
import { addSchool, createInvite, findSchool, openInvites, type School } from "../lib/schools";
import { fullName, signUpStudent, updateStudent } from "../lib/students";
import { register, SAMPLE, testDb } from "./helpers";

const FORM = { last: " Dela  Test ", first: "Kiwi", middle: "m.", suffix: "Jr.", program: "stem", year: "Grade 11" };
let db: Db, sample: School, admin: number;
beforeAll(async () => {
  db = await testDb();
  sample = (await findSchool(db, "sample-high-school"))!;
  admin = (await register(db, "Admin Fake", "plum-river-9", "admin")).id;
});
afterAll(() => db.close());
const meOf = async (id: number) => (await studentForToken(db, await createSession(db, id)))!;

test("a name is put together last name first", () => {
  expect(fullName(FORM).name).toBe("Dela Test, Kiwi M. Jr.");
  expect(fullName({ ...FORM, middle: "", suffix: "" }).name).toBe("Dela Test, Kiwi");
  expect(fullName({ ...FORM, middle: "ñ" }).middle).toBe("Ñ");
  for (const [bad, why] of [[{ last: " " }, "last name"], [{ first: "" }, "first name"], [{ middle: "Ma" }, "one letter"], [{ suffix: "King" }, "suffix"], [{ last: "x".repeat(60) }, "too long"]] as const)
    expect(() => fullName({ ...FORM, ...bad })).toThrow(why);
});

test("a student's course and year must be ones their school has", async () => {
  const kid = await signUpStudent(db, sample, FORM, "plum-river-9");
  const me = await meOf(kid.id);
  expect(me).toMatchObject({ name: "Dela Test, Kiwi M. Jr.", last_name: "Dela Test", program: "STEM", year_level: "Grade 11", level: "shs" });
  await expect(signUpStudent(db, sample, { ...FORM, program: "bs-nursing" }, "plum-river-9")).rejects.toThrow("what you study");
  await expect(signUpStudent(db, sample, { ...FORM, year: "Grade 7" }, "plum-river-9")).rejects.toThrow("grade level");
  // Changing the year keeps the name.
  await updateStudent(db, kid.id, { ...FORM, last: "Impostor", program: "abm", year: "Grade 12" });
  expect(await meOf(kid.id)).toMatchObject({ name: "Dela Test, Kiwi M. Jr.", program: "ABM", year_level: "Grade 12" });
});

test("a student from before names had parts can add them once", async () => {
  const old = await register(db, "Kiwi Old", "plum-river-9");
  expect(studies(await meOf(old.id))).toBe("");
  await updateStudent(db, old.id, { ...FORM, program: "junior-high", year: "Grade 8" });
  expect(await meOf(old.id)).toMatchObject({ name: "Dela Test, Kiwi M. Jr.", level: "jhs" });
  const teacher = await register(db, "Ms. Fake", "plum-river-9", "teacher");
  await expect(updateStudent(db, teacher.id, FORM)).rejects.toThrow("Only students");
});

test("the introduction says who the student is", async () => {
  const intro = (me: object) => introduction({ name: "Dela Test, Kiwi M. Jr.", school: "Fake School", studies: studies({ year_level: null, program: null, level: null, ...me }) }, "Ms. Fern");
  expect(intro({ year_level: "Grade 11", program: "STEM", level: "shs" })).toContain("Good day, Ms. Fern.\n\nI am Dela Test, Kiwi M. Jr., a Grade 11 STEM student at Fake School.");
  expect(intro({ year_level: "Grade 8", program: "Junior High School", level: "jhs" })).toContain("a Grade 8 student at");
  expect(intro({})).toContain("Jr., a student at Fake School.");
});

test("choosing a course shows only the schools that offer it", async () => {
  const nursing = (await findProgram(db, "bs-nursing"))!;
  const schools = await schoolsOffering(db, nursing.id);
  expect(schools.map((s) => s.name)).toEqual(["Amihan Sample University", "Bayani Sample University", "Perlas Sample College of Health"]);
  expect((await listOffered(db, "college")).find((c) => c.id === nursing.id)!.schools).toBe(3);
  expect((await listOffered(db, "jhs")).map((c) => c.slug)).toEqual(["junior-high"]);
  for (const level of ["college", "shs"] as const) for (const c of await listOffered(db, level)) expect(c.schools).toBeGreaterThan(0);
});

test("a new school appears under a course once someone in charge ticks it", async () => {
  const school = await addSchool(db, admin, "Fake Ticked School");
  const head = (await register(db, "Head Fake", "plum-river-9", "principal", school.id)).id;
  // Before that, students can still sign up, without a course.
  expect((await meOf((await signUpStudent(db, school, { ...FORM, program: "", year: "" }, "plum-river-9")).id)).program).toBeNull();
  const sports = (await allPrograms(db)).find((p) => p.slug === "sports")!;
  await setPrograms(db, head, school.id, [sports.id, 0]);
  expect((await programsAt(db, school.id)).map((p) => p.slug)).toEqual(["sports"]);
  expect((await schoolsOffering(db, sports.id)).map((s) => s.id)).toContain(school.id);
  await expect(setPrograms(db, head, SAMPLE, [])).rejects.toThrow("Only the principal");
  await setPrograms(db, admin, school.id, []);
  expect(await programsAt(db, school.id)).toEqual([]);
});

test("codes are random, need nothing typed, and have a limit", async () => {
  const school = await addSchool(db, admin, "Fake Code School");
  const codes = new Set<string>();
  for (let i = 0; i < 100; i++) codes.add(await createInvite(db, admin, school.id, "teacher"));
  expect(codes.size).toBe(100);
  for (const c of codes) expect(c).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  await expect(createInvite(db, admin, school.id, "teacher")).rejects.toThrow("100 unused");
  expect((await openInvites(db, admin, school.id, "teacher"))[0]).toMatchObject({ label: null, made: expect.any(Date) });
});

test("only messages of just emoji are shown large", () => {
  for (const yes of ["🎉", "👍👍", "❤️ 🔥"]) expect(isBigEmoji(yes)).toBe(true);
  for (const no of ["hi 🎉", "123", "", "🎉".repeat(20)]) expect(isBigEmoji(no)).toBe(false);
});
