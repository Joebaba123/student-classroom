import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { decide, getCardPhoto, getPicture, listWaiting, REASONS, sendPictures } from "../lib/approvals";
import type { Db } from "../lib/db";
import { listStaff, openDirectChat } from "../lib/messages";
import { addSchool, createInvite, signUp, type School } from "../lib/schools";
import { overview } from "../lib/supervising";
import { createClass } from "../lib/teaching";
import { register, testDb } from "./helpers";

let db: Db, admin: number, oak: School, elm: School, oakHead: number, elmHead: number, n = 0;
const jpeg = (text: string) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(text.padEnd(200, "."))]);
const ID = jpeg("made-up id"), FACE = jpeg("made-up face");

beforeAll(async () => void (db = await testDb()));
beforeEach(async () => {
  n++;
  admin = (await register(db, "Admin Fake", "plum-river-9", "admin")).id;
  [oak, elm] = [await addSchool(db, admin, `Fake Oak ${n}`), await addSchool(db, admin, `Fake Elm ${n}`)];
  oakHead = (await register(db, "Head Oak", "plum-river-9", "principal", oak.id)).id;
  elmHead = (await register(db, "Head Elm", "plum-river-9", "principal", elm.id)).id;
});
afterAll(() => db.close());

const join = async (role: "teacher" | "principal", school = oak) =>
  (await signUp(db, role, school, `New ${role}`, "plum-river-9", await createInvite(db, admin, school.id, role))).id;

test("new staff can do nothing before they're approved", async () => {
  const teacher = await join("teacher"), head = await join("principal");
  const kid = (await register(db, "Kid", "plum-river-9", "student", oak.id)).id;
  await expect(createClass(db, teacher, "Sneaky class", "")).rejects.toThrow("Only teachers");
  await expect(openDirectChat(db, teacher, oakHead)).rejects.toThrow("only message");
  await expect(openDirectChat(db, kid, teacher)).rejects.toThrow("only message");
  await expect(openDirectChat(db, head, kid)).rejects.toThrow("only message");
  await expect(overview(db, head, oak.id)).rejects.toThrow("Only the principal");
  await expect(createInvite(db, head, oak.id, "teacher")).rejects.toThrow("Only the principal");
  expect((await listStaff(db, kid)).map((s) => s.id)).toEqual([oakHead]);
});

test("a principal decides about their own teachers, and only the super admin about principals", async () => {
  const teacher = await join("teacher"), head = await join("principal");
  for (const id of [teacher, head]) await sendPictures(db, id, ID, FACE);
  expect((await listWaiting(db, oakHead, oak.id)).map((p) => p.id)).toEqual([teacher]);
  expect((await listWaiting(db, admin, oak.id)).map((p) => p.id)).toEqual([teacher, head]);
  await expect(listWaiting(db, oakHead, null)).rejects.toThrow("Only the principal");
  for (const [who, about] of [[elmHead, teacher], [oakHead, head], [teacher, teacher], [head, teacher]]) {
    await expect(getPicture(db, who, about, "selfie")).rejects.toThrow();
    await expect(decide(db, who, about, null)).rejects.toThrow();
  }
  expect(await getPicture(db, oakHead, teacher, "id_card")).toEqual(ID);
  expect(await getPicture(db, admin, head, "selfie")).toEqual(FACE);
  await decide(db, oakHead, teacher, null);
  await decide(db, admin, head, null);
  expect(await createClass(db, teacher, "Real class", "")).toBeGreaterThan(0);
  expect(await getCardPhoto(db, teacher)).toEqual(FACE);
  expect(await getCardPhoto(db, oakHead)).toBeUndefined();
  const [card] = await db.query<{ photo: Uint8Array }>("select photo from card_photos where student_id = $1", [teacher]);
  expect(Buffer.from(card.photo).includes("made-up face")).toBe(false);
  expect(await db.query("select 1 from id_photos where student_id = any($1)", [[teacher, head]])).toEqual([]);
  await expect(decide(db, oakHead, teacher, REASONS[0])).rejects.toThrow("already decided");
});

test("pictures are stored encrypted, and tied to their owner", async () => {
  const [a, b] = [await join("teacher"), await join("teacher")];
  await sendPictures(db, a, ID, FACE);
  await sendPictures(db, b, ID, FACE);
  const [row] = await db.query<{ id_card: Uint8Array }>("select id_card from id_photos where student_id = $1", [a]);
  expect(Buffer.from(row.id_card).includes("made-up id")).toBe(false);
  await db.query("update id_photos set selfie = (select selfie from id_photos where student_id = $1) where student_id = $2", [a, b]);
  await expect(getPicture(db, admin, b, "selfie")).rejects.toThrow();
  vi.stubEnv("ID_PHOTO_KEY", "another key");
  await expect(getPicture(db, admin, a, "selfie")).rejects.toThrow();
  vi.unstubAllEnvs();
});

test("sent-back and forgotten pictures are deleted, and the person can send new ones", async () => {
  const teacher = await join("teacher");
  await expect(sendPictures(db, teacher, Buffer.from("<script>".repeat(50)), FACE)).rejects.toThrow("couldn't read");
  await expect(sendPictures(db, teacher, ID, Buffer.concat([FACE, Buffer.alloc(2_000_000)]))).rejects.toThrow("too large");
  await sendPictures(db, teacher, ID, FACE);
  await expect(sendPictures(db, teacher, ID, FACE)).rejects.toThrow("already sent");
  await expect(decide(db, oakHead, teacher, "Because")).rejects.toThrow("from the list");
  await decide(db, oakHead, teacher, REASONS[0]);
  const state = async () => (await db.query("select approval, review_note, (select count(*)::int from id_photos where student_id = s.id) as pictures from students s where id = $1", [teacher]))[0];
  expect(await state()).toEqual({ approval: "photos", review_note: REASONS[0], pictures: 0 });
  expect(await getCardPhoto(db, teacher)).toBeUndefined();
  await sendPictures(db, teacher, ID, FACE);
  await db.query("update id_photos set sent_at = now() - interval '31 days' where student_id = $1", [teacher]);
  expect(await listWaiting(db, oakHead, oak.id)).toEqual([]);
  expect(await state()).toMatchObject({ approval: "photos", pictures: 0 });
});
