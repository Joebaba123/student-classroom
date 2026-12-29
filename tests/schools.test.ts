import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { joinClass } from "../lib/classes";
import type { Db } from "../lib/db";
import { addSchool, cancelInvite, createInvite, deleteSchool, findSchool, listSchools, openInvites, renameSchool, signUp, type School } from "../lib/schools";
import { signUpStudent } from "../lib/students";
import { deleteAccount, deleteClass, overview } from "../lib/supervising";
import { createClass, getTaught } from "../lib/teaching";
import { register, SAMPLE, signIn, testDb } from "./helpers";

const KID = { last: "Fake", first: "Kid", middle: "", suffix: "", program: "", year: "" };
let db: Db;
let admin: number, oak: School, elm: School, oakHead: number, n = 0;
beforeAll(async () => void (db = await testDb()));
beforeEach(async () => {
  n++;
  admin = (await register(db, "Admin Fake", "plum-river-9", "admin")).id;
  oak = await addSchool(db, admin, `Fake Oak ${n}`);
  elm = await addSchool(db, admin, `Fake Elm ${n}`);
  oakHead = (await register(db, "Head Oak", "plum-river-9", "principal", oak.id)).id;
});
afterAll(() => db.close());

test("everything from before schools belongs to the first school", async () => {
  expect(await db.query("select 1 from students where school_id is null and role <> 'admin'")).toEqual([]);
  // The previous version of the app adds rows without naming a school, and must still work after a rollback.
  const [old] = await db.query<{ school_id: number }>(
    "insert into students (student_no, name, password_hash, role) values ($1, 'Old App', '!', 'teacher') returning school_id", [`TC-OLD${n}`]);
  expect(old.school_id).toBe(SAMPLE);
});

test("a new school gets a readable link and a principal code", async () => {
  const school = await addSchool(db, admin, `  Fake  Niño's Academy ${n} `);
  expect(school).toMatchObject({ name: `Fake Niño's Academy ${n}`, slug: `fake-ninos-academy-${n}` });
  expect(await findSchool(db, school.slug)).toEqual(school);
  expect((await listSchools(db)).map((s) => s.id)).toContain(school.id);
  const [invite] = await openInvites(db, admin, school.id, "principal");
  expect((await signUp(db, "principal", school, "Head", "plum-river-9", invite.code)).school_id).toBe(school.id);
  await expect(addSchool(db, admin, school.name.toUpperCase())).rejects.toThrow("already a school");
  // Different names can shorten to the same link.
  expect((await addSchool(db, admin, `Fake Ninos Academy ${n}`)).slug).not.toBe(school.slug);
  expect((await addSchool(db, admin, "学校".repeat(n))).slug).toMatch(/^school/);
});

test("a teacher needs a code made for their school, and it works once", async () => {
  const code = await createInvite(db, oakHead, oak.id, "teacher");
  for (const wrong of ["", "NOPE-NOPE"]) await expect(signUp(db, "teacher", oak, "Sneaky", "plum-river-9", wrong)).rejects.toThrow("doesn't work");
  await expect(signUp(db, "teacher", elm, "Elsewhere", "plum-river-9", code)).rejects.toThrow("doesn't work");
  await expect(signUp(db, "principal", oak, "Climber", "plum-river-9", code)).rejects.toThrow("doesn't work");
  // A refused password doesn't use the code up.
  await expect(signUp(db, "teacher", oak, "Ms. Fake", "short", code)).rejects.toThrow("password");
  const both = await Promise.allSettled(["A", "B"].map((x) => signUp(db, "teacher", oak, x, "plum-river-9", code.toLowerCase().replace("-", " "))));
  expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(await openInvites(db, oakHead, oak.id, "teacher")).toEqual([]);
});

test("students need no code; the super admin needs the private one", async () => {
  expect((await signUpStudent(db, oak, KID, "plum-river-9")).student_no).toMatch(/^SC-/);
  await expect(signUpStudent(db, undefined, KID, "plum-river-9")).rejects.toThrow("Choose your school");
  await expect(signUp(db, "admin", undefined, "Fake", "plum-river-9", "guess")).rejects.toThrow("super admin code");
});

test("every code works once, including a second one for the same school", async () => {
  for (const role of ["principal", "teacher"] as const)
    for (const n of [1, 2]) {
      const code = await createInvite(db, admin, oak.id, role);
      await signUp(db, role, oak, `Fake ${role} ${n}`, "plum-river-9", code);
      for (const other of [oak, elm])
        await expect(signUp(db, role, other, "Copycat", "plum-river-9", code)).rejects.toThrow("works once");
    }
});

test("a cancelled code stops working", async () => {
  const code = await createInvite(db, oakHead, oak.id, "teacher");
  const [invite] = await openInvites(db, oakHead, oak.id, "teacher");
  await cancelInvite(db, oakHead, invite.id);
  await expect(signUp(db, "teacher", oak, "Ms. Gone", "plum-river-9", code)).rejects.toThrow("doesn't work");
});

test("schools are closed to each other", async () => {
  const teacher = (await register(db, "Mr. Elm", "plum-river-9", "teacher", elm.id)).id;
  const cls = await createClass(db, teacher, "Elm Class", "");
  const code = (await getTaught(db, teacher, cls))!.code;
  const outsider = await register(db, "Oak Kid", "plum-river-9", "student", oak.id);
  await expect(joinClass(db, outsider.id, code)).rejects.toThrow("No class at your school");
  await joinClass(db, (await register(db, "Elm Kid", "plum-river-9", "student", elm.id)).id, code);
  await expect(signIn(db, outsider.student_no, "plum-river-9", "student", elm.id)).rejects.toThrow("different school");
  // The other school is only mentioned after the right password.
  await expect(signIn(db, outsider.student_no, "plum-river-8", "student", elm.id)).rejects.toThrow("don't match");

  await expect(overview(db, oakHead, elm.id)).rejects.toThrow("Only the principal");
  await expect(deleteAccount(db, oakHead, teacher)).rejects.toThrow("Only the principal");
  await expect(deleteClass(db, oakHead, cls)).rejects.toThrow("Only the principal");
  await expect(createInvite(db, oakHead, elm.id, "teacher")).rejects.toThrow("Only the principal");
  await expect(openInvites(db, oakHead, elm.id, "teacher")).rejects.toThrow("Only the principal");
  const own = await overview(db, oakHead, oak.id);
  expect(own.totals).toEqual({ teachers: 0, students: 1, classes: 0 });
  expect(own.students.map((s) => s.name)).toEqual(["Oak Kid"]);
  expect((await overview(db, admin, elm.id)).classes).toHaveLength(1);
});

test("only the super admin manages schools and principals", async () => {
  for (const change of [
    () => addSchool(db, oakHead, "Mine"), () => renameSchool(db, oakHead, oak.id, "Mine"), () => deleteSchool(db, oakHead, oak.id, oak.name),
    () => createInvite(db, oakHead, oak.id, "principal"), () => openInvites(db, oakHead, oak.id, "principal"),
  ]) await expect(change()).rejects.toThrow("Only the");
  await expect(deleteAccount(db, oakHead, oakHead)).rejects.toThrow("no longer exists");
  await deleteAccount(db, admin, oakHead);
  expect((await overview(db, admin, oak.id)).principals).toEqual([]);
  await expect(deleteAccount(db, admin, admin)).rejects.toThrow("no longer exists");
});

test("renaming keeps the link; deleting needs the name and leaves other schools alone", async () => {
  await renameSchool(db, admin, oak.id, `Renamed ${n}`);
  expect(await findSchool(db, oak.slug)).toMatchObject({ name: `Renamed ${n}` });
  await expect(renameSchool(db, admin, oak.id, elm.name)).rejects.toThrow("already a school");
  const teacher = (await register(db, "Mr. Oak", "plum-river-9", "teacher", oak.id)).id;
  await createClass(db, teacher, "Oak Class", "");
  const before = (await overview(db, admin, SAMPLE)).totals;
  await expect(deleteSchool(db, admin, oak.id, oak.name)).rejects.toThrow("isn't this school's name");
  await deleteSchool(db, admin, oak.id, `renamed ${n}`);
  expect(await findSchool(db, oak.slug)).toBeUndefined();
  expect(await db.query("select 1 from students where id = $1", [teacher])).toEqual([]);
  expect((await overview(db, admin, SAMPLE)).totals).toEqual(before);
});
