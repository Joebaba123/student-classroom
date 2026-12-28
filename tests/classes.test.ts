import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { register } from "../lib/accounts";
import { createGroup, getClass, joinClass, joinGroup, leaveGroup, listClasses } from "../lib/classes";
import { migrate, type Db } from "../lib/db";
import { seed } from "../lib/seed";
import { testDb } from "./helpers";

let db: Db;
let me: number;
const student = async () => (await register(db, "Fake Student", "password1")).id;
beforeAll(async () => void (db = await testDb()));
beforeEach(async () => void (me = await student()));
afterAll(() => db.close());

test("a class code adds the class to the dashboard", async () => {
  expect(await listClasses(db, me)).toEqual([]);
  await joinClass(db, me, " math 7k2 ");
  const [card] = await listClasses(db, me);
  expect(card).toMatchObject({ name: "General Mathematics", group_name: null });
  expect(card.classmates).toBeGreaterThanOrEqual(4);
});

test("wrong and repeated codes explain themselves", async () => {
  await expect(joinClass(db, me, "NOPE-123")).rejects.toThrow("No class uses that code");
  await expect(joinClass(db, me, "")).rejects.toThrow("No class uses that code");
  await joinClass(db, me, "SCI-4QX");
  await expect(joinClass(db, me, "SCI-4QX")).rejects.toThrow("already in Earth Science");
});

test("a class is hidden from students who haven't joined it", async () => {
  const cls = await joinClass(db, me, "ENG-9TB");
  expect(await getClass(db, me, cls.id)).toBeDefined();
  expect(await getClass(db, await student(), cls.id)).toBeUndefined();
});

test("students can create, join and leave groups, one per class", async () => {
  const cls = await joinClass(db, me, "ICT-3HV");
  const id = await createGroup(db, me, cls.id, "  Team   Tala ");
  expect((await listClasses(db, me))[0].group_name).toBe("Team Tala");
  const other = (await getClass(db, me, cls.id))!.groups.find((g) => g.name === "Team Agila")!;
  await expect(joinGroup(db, me, other.id)).rejects.toThrow("already in a group");
  await expect(createGroup(db, me, cls.id, "Second")).rejects.toThrow("already in a group");
  await leaveGroup(db, me, id);
  await joinGroup(db, me, other.id);
  expect((await listClasses(db, me))[0].group_name).toBe("Team Agila");
});

test("a refused second group is not left behind empty", async () => {
  const cls = await joinClass(db, me, "ICT-3HV");
  await createGroup(db, me, cls.id, "Kept");
  await createGroup(db, me, cls.id, "Discarded").catch(() => {});
  expect((await getClass(db, me, cls.id))!.groups.map((g) => g.name)).not.toContain("Discarded");
});

test("groups need class membership and a free name", async () => {
  const cls = await joinClass(db, me, "ICT-3HV");
  const agila = (await getClass(db, me, cls.id))!.groups.find((g) => g.name === "Team Agila")!;
  const outsider = await student();
  await expect(joinGroup(db, outsider, agila.id)).rejects.toThrow("Join the class first");
  await expect(createGroup(db, outsider, cls.id, "Sneaky")).rejects.toThrow("Join the class first");
  await expect(createGroup(db, me, cls.id, "team agila")).rejects.toThrow("already has a group");
});

test("simultaneous joins can't overfill a group", async () => {
  const cls = await joinClass(db, me, "ENG-9TB");
  const id = await createGroup(db, me, cls.id, "Full House");
  const rush = await Promise.all(Array.from({ length: 8 }, student));
  for (const s of rush) await joinClass(db, s, "ENG-9TB");
  const results = await Promise.allSettled(rush.map((s) => joinGroup(db, s, id)));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(4);
  expect((await getClass(db, me, cls.id))!.groups.find((g) => g.id === id)!.members).toHaveLength(5);
});

test("migrating and seeding again changes nothing", async () => {
  const count = () => db.query("select (select count(*) from classes) c, (select count(*) from messages) m, (select count(*) from groups) g");
  const before = await count();
  expect(await migrate(db)).toEqual([]);
  await seed(db);
  expect(await count()).toEqual(before);
});
