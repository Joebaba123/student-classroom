import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { createSession, studentForToken } from "../lib/accounts";
import { finishChallenge, getChallenge, isTrusted, issueCode, setEmail, startChallenge, startReset, trustDevice, type Purpose } from "../lib/challenges";
import type { Db } from "../lib/db";
import { WrongGuess } from "../lib/errors";
import { cleanEmail, testCode } from "../lib/mail";
import { register, SAMPLE, signIn, testDb } from "./helpers";

let db: Db, n = 0;
beforeAll(async () => void (db = await testDb()));
afterAll(() => db.close());
afterEach(() => vi.unstubAllEnvs());

/** Someone with a confirmed address. As on the real site, codes are random. */
async function person() {
  vi.stubEnv("DATABASE_URL", "set");
  const s = await register(db, `Fake Coder ${++n}`, "plum-river-9");
  const email = `coder${n}@gmail.com`;
  await db.query("update students set email = $2 where id = $1", [s.id, email]);
  return { ...s, email };
}
const begin = (s: { id: number; email: string }, purpose: Purpose = "sign-in") => startChallenge(db, { studentId: s.id, purpose, next: "dashboard", email: s.email });
async function codeFor(token: string): Promise<{ to: string; code: string }> {
  let sent = { to: "", code: "" };
  await issueCode(db, token, async (to, code) => void (sent = { to, code }));
  return sent;
}
const wrongOf = (code: string) => (code === "111111" ? "222222" : "111111");

test("a code finishes its own step, once", async () => {
  const s = await person();
  const [mine, other] = [await begin(s), await begin(s)];
  const { to, code } = await codeFor(mine);
  expect(to).toBe(s.email);
  expect(code).toMatch(/^\d{6}$/);
  await codeFor(other);
  await expect(finishChallenge(db, mine, wrongOf(code))).rejects.toThrow(WrongGuess);
  const both = await Promise.allSettled([1, 2].map(() => finishChallenge(db, mine, ` ${code} `)));
  expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(await getChallenge(db, mine)).toBeUndefined();
  expect(JSON.stringify(await db.query("select * from challenges"))).not.toContain(other);
});

test("guessing stops after five tries, even when sent together", async () => {
  const token = await begin(await person());
  const { code } = await codeFor(token);
  const tries = await Promise.allSettled(Array.from({ length: 20 }, () => finishChallenge(db, token, wrongOf(code))));
  expect(tries.filter((t) => t.status === "rejected" && t.reason instanceof WrongGuess)).toHaveLength(5);
  await expect(finishChallenge(db, token, code)).rejects.toThrow("Too many wrong codes");
});

test("an old code and a replaced code don't work", async () => {
  const token = await begin(await person());
  const first = (await codeFor(token)).code;
  let second = (await codeFor(token)).code;
  while (second === first) second = (await codeFor(token)).code;
  await expect(finishChallenge(db, token, first)).rejects.toThrow("wrong or too old");
  await db.query("update challenges set code_expires_at = now() - interval '1 second'");
  await expect(finishChallenge(db, token, second)).rejects.toThrow("wrong or too old");
});

test("an address is saved only after its code comes back", async () => {
  const s = await person();
  const token = await startChallenge(db, { studentId: s.id, purpose: "email", next: "dashboard", email: null });
  await setEmail(db, token, "First@Gmail.com");
  const { to, code } = await codeFor(token);
  expect(to).toBe("first@gmail.com");
  const email = async () => (await db.query<{ email: string }>("select email from students where id = $1", [s.id]))[0].email;
  // A code for one address can't confirm another.
  await setEmail(db, token, "second@yahoo.com");
  await expect(finishChallenge(db, token, code)).rejects.toThrow(WrongGuess);
  expect(await email()).toBe(s.email);
  const again = await codeFor(token);
  expect((await finishChallenge(db, token, again.code)).oldEmail).toBe(s.email);
  expect(await email()).toBe("second@yahoo.com");
  // A sign-in step can't be turned into a change of address.
  await expect(setEmail(db, await begin(s), "thief@gmail.com")).rejects.toThrow("too long");
});

test("a reset changes the password and signs out every device", async () => {
  const s = await person();
  const session = await createSession(db, s.id);
  const device = await trustDevice(db, s.id);
  expect(await isTrusted(db, s.id, device)).toBe(true);
  expect(await isTrusted(db, (await person()).id, device)).toBe(false);
  const token = await startReset(db, s.student_no, "student", SAMPLE);
  const { code } = await codeFor(token);
  await expect(finishChallenge(db, token, code, "password1")).rejects.toThrow("too easy");
  await finishChallenge(db, token, code, "jeep-mango-7");
  expect(await studentForToken(db, session)).toBeUndefined();
  expect(await isTrusted(db, s.id, device)).toBe(false);
  expect((await signIn(db, s.student_no, "jeep-mango-7")).id).toBe(s.id);
});

test("a reset for a made-up ID, or at another school, sends nothing and can't finish", async () => {
  const s = await person();
  for (const token of [await startReset(db, "SC-ZZZZ99", "student", SAMPLE), await startReset(db, s.student_no, "student", 999)]) {
    expect((await codeFor(token)).to).toBe("");
    await expect(finishChallenge(db, token, "123456", "jeep-mango-7")).rejects.toThrow("wrong or too old");
  }
});

test("one inbox can't be flooded, and asking for resets doesn't use up sign-in codes", async () => {
  const s = await person();
  const sent = await Promise.allSettled(Array.from({ length: 12 }, async () => codeFor(await begin(s, "reset"))));
  expect(sent.filter((r) => r.status === "fulfilled")).toHaveLength(8);
  expect((await codeFor(await begin(s))).to).toBe(s.email);
});

test("only Gmail and Yahoo addresses work, and test addresses only where allowed", () => {
  vi.stubEnv("DATABASE_URL", "set");
  expect(cleanEmail(" Kiwi.Fake@Yahoo.com.ph ")).toBe("kiwi.fake@yahoo.com.ph");
  for (const bad of ["", "kiwi", "kiwi@gmail", "a@gmail.com\nBcc: b@gmail.com", "a b@gmail.com", "kiwi@throwaway.test", "kiwi@example.com", "kiwi@gmail.com.evil.test"])
    expect(() => cleanEmail(bad), bad).toThrow();
  expect(testCode("kiwi@example.com")).toBeUndefined();
  vi.stubEnv("MAIL_TEST_KEY", "a-test-key");
  expect(cleanEmail("kiwi@example.com")).toBe("kiwi@example.com");
  expect(testCode("kiwi@example.com")).toMatch(/^\d{6}$/);
  expect(testCode("kiwi@gmail.com")).toBeUndefined();
});
