import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createSession, isAdminCode, studentForToken } from "../lib/accounts";
import { createGroup, joinClass, listClasses } from "../lib/classes";
import type { Db } from "../lib/db";
import { openClassChat, openGroupChat, readMessages, sendMessage } from "../lib/messages";
import { seed } from "../lib/seed";
import { deleteAccount, deleteClass, overview } from "../lib/supervising";
import { createClass, getTaught } from "../lib/teaching";
import { register, SAMPLE, signIn, testDb } from "./helpers";

let db: Db;
let principal: number, faker: number, ana: number, classId: number;
beforeAll(async () => void (db = await testDb()));
beforeEach(async () => {
  principal = (await register(db, "Principal Fake", "plum-river-9", "principal")).id;
  faker = (await register(db, "Mr. Faker 100%", "plum-river-9", "teacher")).id;
  ana = (await register(db, "Fake Ana", "plum-river-9")).id;
  classId = await createClass(db, faker, "Fake Magic", "");
  await joinClass(db, ana, (await getTaught(db, faker, classId))!.code);
});
afterAll(() => db.close());

test("only the private code makes a super admin", () => {
  vi.stubEnv("DATABASE_URL", "postgres://made-up");
  vi.stubEnv("ADMIN_CODE", "FAKE-CODE-2345");
  expect(isAdminCode(" fake code 2345 ")).toBe(true);
  for (const wrong of ["", "FAKE-CODE-2346", "LOCAL-SUPER-ADMIN"]) expect(isAdminCode(wrong)).toBe(false);
  // Online, a missing or short code means nobody gets in, not everybody.
  for (const unsafe of [undefined, "", "SHORT"]) {
    vi.stubEnv("ADMIN_CODE", unsafe);
    for (const guess of ["", "SHORT", "LOCAL-SUPER-ADMIN"]) expect(isAdminCode(guess)).toBe(false);
  }
  vi.unstubAllEnvs();
});

test("the principal sees every teacher, student and class, and can search", async () => {
  const all = await overview(db, principal, SAMPLE);
  expect(all.teachers.find((t) => t.id === faker)).toMatchObject({ classes: ["Fake Magic"] });
  expect(all.students.find((s) => s.id === ana)).toMatchObject({ classes: ["Fake Magic"] });
  expect(all.classes.find((c) => c.id === classId)).toMatchObject({ teacher: "Mr. Faker 100%", students: ["Fake Ana"] });
  expect(all.classes.map((c) => c.name)).toContain("General Mathematics");
  const found = await overview(db, principal, SAMPLE, "faker 100%");
  expect(found.teachers.map((t) => t.name)).toContain("Mr. Faker 100%");
  expect(found.students).toEqual([]);
  // Wildcards are searched for as plain characters.
  expect((await overview(db, principal, SAMPLE, "_")).students).toEqual([]);
});

test("deleting a fake teacher signs them out and takes their classes, but not the students", async () => {
  const teacherNo = (await overview(db, principal, SAMPLE)).teachers.find((t) => t.id === faker)!.student_no;
  const token = await createSession(db, faker);
  const chat = await openClassChat(db, faker, classId);
  await sendMessage(db, faker, chat, "fake news");
  await openGroupChat(db, ana, await createGroup(db, ana, classId, "Fake Group"));
  await deleteAccount(db, principal, faker);
  expect(await studentForToken(db, token)).toBeUndefined();
  await expect(signIn(db, teacherNo, "plum-river-9", "teacher")).rejects.toThrow("don't match");
  expect(await listClasses(db, ana)).toEqual([]);
  expect(await db.query("select 1 from messages where body = 'fake news'")).toEqual([]);
  expect((await overview(db, principal, SAMPLE)).students.map((s) => s.id)).toContain(ana);
});

test("a student or a class can be deleted on its own", async () => {
  const chat = await openClassChat(db, faker, classId);
  await sendMessage(db, ana, chat, "from ana");
  await deleteAccount(db, principal, ana);
  expect(await readMessages(db, faker, chat)).toEqual([]);
  expect((await getTaught(db, faker, classId))!.roster).toEqual([]);
  await deleteClass(db, principal, classId);
  expect(await getTaught(db, faker, classId)).toBeUndefined();
  expect((await overview(db, principal, SAMPLE)).teachers.map((t) => t.id)).toContain(faker);
});

test("nobody else can supervise, and a principal can't delete a principal", async () => {
  for (const other of [faker, ana]) {
    await expect(overview(db, other, SAMPLE)).rejects.toThrow("Only the principal");
    await expect(deleteAccount(db, other, ana)).rejects.toThrow("Only the principal");
    await expect(deleteClass(db, other, classId)).rejects.toThrow("Only the principal");
  }
  await expect(deleteAccount(db, principal, principal)).rejects.toThrow("no longer exists");
});

test("made-up classes the principal deletes don't come back with the next deployment", async () => {
  const english = (await overview(db, principal, SAMPLE, "Creative Writing")).classes[0];
  await deleteClass(db, principal, english.id);
  await seed(db);
  expect((await overview(db, principal, SAMPLE, "Creative Writing")).classes).toEqual([]);
});
