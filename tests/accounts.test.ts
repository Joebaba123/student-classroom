import { afterAll, beforeAll, expect, test } from "vitest";
import { createSession, endSession, normalizeStudentNo, studentForToken } from "../lib/accounts";
import type { Db } from "../lib/db";
import { register, signIn, testDb } from "./helpers";

let db: Db;
beforeAll(async () => void (db = await testDb()));
afterAll(() => db.close());

test("every new student gets a different, readable ID", async () => {
  const students = await Promise.all(Array.from({ length: 20 }, (_, i) => register(db, `Fake ${i}`, "plum-river-9")));
  expect(new Set(students.map((s) => s.student_no)).size).toBe(20);
  for (const s of students) expect(s.student_no).toMatch(/^SC-[2-9A-HJKMNP-TV-Z]{6}$/);
});

test("IDs can be typed loosely", () => {
  for (const typed of ["SC-7K3M9Q", "sc 7k3m9q", "7k3m9q", " sc7k3-m9q "])
    expect(normalizeStudentNo(typed)).toBe("SC-7K3M9Q");
  expect(normalizeStudentNo("scab22")).toBe("SC-SCAB22");
});

test("bad names and short passwords are refused", async () => {
  await expect(register(db, "   ", "plum-river-9")).rejects.toThrow("name");
  await expect(register(db, "Fake", "short")).rejects.toThrow("password");
});

test("sign-in needs the right password, and stores no plain password", async () => {
  const s = await register(db, "Fake Signin", "plum-river-9");
  expect((await signIn(db, s.student_no.toLowerCase(), "plum-river-9")).id).toBe(s.id);
  await expect(signIn(db, s.student_no, "plum-river-8")).rejects.toThrow("don't match");
  await expect(signIn(db, "SC-ZZZZZZ", "plum-river-9")).rejects.toThrow("don't match");
  const [row] = await db.query<{ password_hash: string }>("select password_hash from students where id = $1", [s.id]);
  expect(row.password_hash).not.toContain("plum-river-9");
});

test("seeded classmates can't be signed in to", async () => {
  await expect(signIn(db, "SC-AAAA22", "!")).rejects.toThrow("don't match");
  await expect(signIn(db, "SC-AAAA22", "")).rejects.toThrow();
});

test("five wrong passwords lock the ID, even for the right password", async () => {
  const s = await register(db, "Fake Locked", "plum-river-9");
  for (let i = 0; i < 5; i++) await expect(signIn(db, s.student_no, "nope")).rejects.toThrow("don't match");
  await expect(signIn(db, s.student_no, "plum-river-9")).rejects.toThrow("15 minutes");
  await db.query("update students set locked_until = now() - interval '1 second' where id = $1", [s.id]);
  expect((await signIn(db, s.student_no, "plum-river-9")).id).toBe(s.id);
});

test("sessions work until they end or expire", async () => {
  const s = await register(db, "Fake Session", "plum-river-9");
  const token = await createSession(db, s.id);
  expect((await studentForToken(db, token))?.id).toBe(s.id);
  expect(await studentForToken(db, "made-up")).toBeUndefined();
  await endSession(db, token);
  expect(await studentForToken(db, token)).toBeUndefined();
  const old = await createSession(db, s.id);
  await db.query("update sessions set expires_at = now() - interval '1 second'");
  expect(await studentForToken(db, old)).toBeUndefined();
});
