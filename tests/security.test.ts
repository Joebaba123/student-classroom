import { afterAll, beforeAll, expect, test } from "vitest";
import { changePassword, countSessions, createSession, studentForToken } from "../lib/accounts";
import type { Db } from "../lib/db";
import { UserError, WrongGuess } from "../lib/errors";
import { limited, LIMITS } from "../lib/limits";
import { checkPassword } from "../lib/passwords";
import { register, signIn, testDb } from "./helpers";

let db: Db;
beforeAll(async () => void (db = await testDb()));
afterAll(() => db.close());

test("easy passwords are refused", () => {
  for (const easy of ["password1", "Password123!", "qwerty2026", "iloveyou143", "12345678", "20100115", "aaaaaaaa", "Sampleton1", "KiwiSampleton", "sampleton-kiwi"])
    expect(() => checkPassword(easy, "Sampleton, Kiwi"), easy).toThrow("too easy");
  for (const fine of ["mango-jeep-carabao", "made-up-pass", "tr1cycle!rain"]) checkPassword(fine, "Sampleton, Kiwi");
});

test("many guesses at the same moment can't get past the lock", async () => {
  const s = await register(db, "Fake Target", "plum-river-9");
  const tries = await Promise.allSettled(Array.from({ length: 30 }, () => signIn(db, s.student_no, "wrong-guess")));
  expect(tries.filter((t) => t.status === "rejected" && t.reason instanceof WrongGuess)).toHaveLength(5);
  await expect(signIn(db, s.student_no, "plum-river-9")).rejects.toThrow("15 minutes");
});

test("changing a password needs the current one and signs out every device", async () => {
  const s = await register(db, "Fake Changer", "plum-river-9");
  const tokens = [await createSession(db, s.id), await createSession(db, s.id)];
  expect(await countSessions(db, s.id)).toBe(2);
  await expect(changePassword(db, s.id, "not-this-one", "jeep-mango-7")).rejects.toThrow("current password");
  await expect(changePassword(db, s.id, "plum-river-9", "password1")).rejects.toThrow("too easy");
  expect(await studentForToken(db, tokens[0])).toBeDefined();
  await changePassword(db, s.id, "plum-river-9", "jeep-mango-7");
  for (const t of tokens) expect(await studentForToken(db, t)).toBeUndefined();
  await expect(signIn(db, s.student_no, "plum-river-9")).rejects.toThrow("don't match");
  expect((await signIn(db, s.student_no, "jeep-mango-7")).id).toBe(s.id);
});

test("one connection runs out of guesses, and others don't", async () => {
  const guess = (who: string) => limited(db, "staff-code", who, async () => { throw new WrongGuess("wrong"); });
  const tries = await Promise.allSettled(Array.from({ length: LIMITS["staff-code"].max + 10 }, () => guess("1.2.3.4")));
  expect(tries.filter((t) => t.status === "rejected" && t.reason instanceof WrongGuess)).toHaveLength(LIMITS["staff-code"].max);
  await expect(limited(db, "staff-code", "1.2.3.4", async () => "in")).rejects.toThrow("Too many tries");
  expect(await limited(db, "staff-code", "5.6.7.8", async () => "in")).toBe("in");
  expect(JSON.stringify(await db.query("select key from limits"))).not.toContain("1.2.3.4");
  await db.query("update limits set resets_at = now() - interval '1 second'");
  expect(await limited(db, "staff-code", "1.2.3.4", async () => "in")).toBe("in");
});

test("only what counts is counted", async () => {
  const count = async () => (await db.query<{ n: number }>("select coalesce(sum(n), 0)::int as n from limits where key like 'class-code:%' or key like 'sign-up:%'"))[0].n;
  await limited(db, "class-code", "kid", async () => "right");
  await limited(db, "class-code", "kid", async () => { throw new UserError("already in"); }).catch(() => {});
  await limited(db, "sign-up", "net", async () => { throw new UserError("no name"); }).catch(() => {});
  expect(await count()).toBe(0);
  await limited(db, "sign-up", "net", async () => "made");
  expect(await count()).toBe(1);
});
