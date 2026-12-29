import { afterAll, beforeAll, expect, test } from "vitest";
import { createSession, endSession, studentForToken } from "../lib/accounts";
import type { Db } from "../lib/db";
import { markFixed, markSeen, record, recordWrongPassword, reportProblem, watch } from "../lib/watching";
import { register, testDb } from "./helpers";

let db: Db;
let admin: number;
beforeAll(async () => {
  db = await testDb();
  admin = (await register(db, "Admin Fake", "plum-river-9", "admin")).id;
});
afterAll(() => db.close());
const person = async (id: number) => (await watch(db, admin)).people.find((p) => p.id === id)!;

test("people are online while a page is open, and offline after leaving or signing out", async () => {
  const kid = await register(db, "Fake Online", "plum-river-9");
  expect(await person(kid.id)).toMatchObject({ online: false, last_seen_at: null });
  const token = await createSession(db, kid.id);
  expect((await studentForToken(db, token))!.stale).toBe(true);
  await markSeen(db, kid.id);
  expect((await studentForToken(db, token))!.stale).toBe(false);
  expect((await person(kid.id)).online).toBe(true);
  expect((await watch(db, admin)).people[0].id).toBe(kid.id);
  expect((await watch(db, admin)).schools.find((s) => s.id === 1)!.online).toBe(1);
  await db.query("update students set last_seen_at = now() - interval '3 minutes' where id = $1", [kid.id]);
  expect((await person(kid.id)).online).toBe(false);
  await markSeen(db, kid.id);
  await endSession(db, token);
  expect((await person(kid.id)).online).toBe(false);
});

test("activity is listed newest first, without repeating chatter", async () => {
  const kid = await register(db, "Fake Busy", "plum-river-9");
  await record(db, kid, "signed in");
  for (let i = 0; i < 3; i++) await record(db, kid, "is sending messages", { quietMinutes: 5 });
  const mine = (await watch(db, admin)).activity.filter((a) => a.actor.startsWith("Fake Busy"));
  expect(mine.map((a) => a.what)).toEqual(["is sending messages", "signed in"]);
  expect(mine[0].school).toBe("Sample High School");
});

test("repeats of one problem are counted together, whatever the ids in them", async () => {
  const report = (n: number, version: string) =>
    reportProblem(db, { source: "server", message: `TypeError: no row ${n}`, place: `/classes/${n}?q=secret`, person: "Fake Ana" }, version);
  await report(1, "v1");
  await report(22, "v2");
  const [p] = (await watch(db, admin, "", "v2")).problems;
  expect(p).toMatchObject({ times: 2, place: "/classes/#", first_version: "v1", last_version: "v2", last_person: "Fake Ana", title: "A bug on /classes/#" });
  await markFixed(db, admin, p.id);
  expect((await watch(db, admin)).problems).toEqual([]);
  await report(3, "v3");
  expect((await watch(db, admin)).problems).toHaveLength(1);
  await markFixed(db, admin, p.id);
});

test("likely causes are explained", async () => {
  const cause = async (message: string, live = "v1") => {
    await reportProblem(db, { source: "server", message, place: "/x" }, "v1");
    const [p] = (await watch(db, admin, "", live)).problems;
    await markFixed(db, admin, p.id);
    return `${p.title}. ${p.cause}`;
  };
  expect(await cause("error: relation \"schools\" does not exist")).toContain("database don't match");
  expect(await cause("Error: connect ECONNREFUSED 127.0.0.1:5432")).toContain("couldn't reach the database");
  expect(await cause("Error: Failed to find Server Action \"abc\"")).toContain("old page open");
  expect(await cause("TypeError: x is undefined")).toContain("latest update probably caused it");
  expect(await cause("TypeError: x is undefined", "v2")).toContain("may already be fixed");
});

test("repeated wrong passwords and codes raise a warning", async () => {
  const kid = await register(db, "Fake Target", "plum-river-9");
  for (let i = 0; i < 4; i++) await recordWrongPassword(db, kid.student_no);
  expect((await watch(db, admin)).warnings).toEqual([]);
  await recordWrongPassword(db, kid.student_no);
  await recordWrongPassword(db, "SC-NOBODY");
  for (let i = 0; i < 5; i++) await record(db, { name: "Someone", school_id: 1 }, "typed a wrong teacher code", { kind: "wrong-code" });
  const titles = (await watch(db, admin)).warnings.map((w) => w.title);
  expect(titles).toContain(`5 wrong passwords for Fake Target (${kid.student_no})`);
  expect(titles).toContain("5 wrong sign-up codes at Sample High School");
});

test("a flood of invented browser errors stops being stored", async () => {
  const word = (i: number) => i.toString().replace(/\d/g, (d) => "abcdefghij"[+d]);
  for (let i = 0; i < 105; i++) await reportProblem(db, { source: "browser", message: `Fake ${word(i)}`, place: "/" });
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from problems where source = 'browser'");
  expect(n).toBe(100);
});

test("only the super admin can watch", async () => {
  const head = (await register(db, "Head Fake", "plum-river-9", "principal")).id;
  await expect(watch(db, head)).rejects.toThrow("Only the principal");
  await expect(markFixed(db, head, 1)).rejects.toThrow("Only the principal");
});
