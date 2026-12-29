import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { createGroup, getClass, joinClass, joinGroup, listClasses } from "../lib/classes";
import type { Db } from "../lib/db";
import {
  deleteMessage, getConversation, listConversations, openClassChat, openDirectChat, openGroupChat, pickSomeone, react, readMessages, sendMessage, unreadSummary,
} from "../lib/messages";
import { allowBack, changeCode, createClass, createClassGroup, deleteClassChat, deleteGroup, getTaught, listTaught, removeStudent, setGroup } from "../lib/teaching";
import { register, signIn, testDb } from "./helpers";

let db: Db;
let teacher: number, rival: number, ana: number, classId: number, code: string;
const student = async (name = "Fake Student") => (await register(db, name, "plum-river-9")).id;
beforeAll(async () => void (db = await testDb()));
beforeEach(async () => {
  teacher = (await register(db, "Ms. Fake Teacher", "plum-river-9", "teacher")).id;
  rival = (await register(db, "Mr. Fake Rival", "plum-river-9", "teacher")).id;
  ana = await student("Fake Ana");
  classId = await createClass(db, teacher, "  Fake   Biology ", "Mon, 9:00 AM");
  code = (await getTaught(db, teacher, classId))!.code;
});
afterAll(() => db.close());

test("teachers get their own kind of ID and can sign in with it", async () => {
  const t = await register(db, "Ms. Fake", "plum-river-9", "teacher");
  expect(t.student_no).toMatch(/^TC-\w{6}$/);
  expect((await signIn(db, t.student_no.toLowerCase().replace("-", " "), "plum-river-9", "teacher")).role).toBe("teacher");
  await expect(signIn(db, t.student_no, "plum-river-9")).rejects.toThrow("isn't a student ID");
  await expect(signIn(db, "SC-AAAA22", "plum-river-9", "teacher")).rejects.toThrow("isn't a teacher ID");
});

test("a new class has a code that lets students in, and lists them", async () => {
  expect(code).toMatch(/^\w{3}-\w{3}$/);
  await joinClass(db, ana, code.toLowerCase());
  await createGroup(db, ana, classId, "Fake Group");
  expect((await listClasses(db, ana))[0]).toMatchObject({ name: "Fake Biology", teacher: "Ms. Fake Teacher" });
  expect(await listTaught(db, teacher)).toMatchObject([{ id: classId, students: 1 }]);
  expect((await getTaught(db, teacher, classId))!.roster).toMatchObject([{ id: ana, name: "Fake Ana", group_name: "Fake Group" }]);
});

test("students can't create classes, and teachers can't join them", async () => {
  await expect(createClass(db, ana, "Nope", "")).rejects.toThrow("Only teachers");
  await expect(createClass(db, teacher, " ", "")).rejects.toThrow("class name");
  await expect(joinClass(db, rival, code)).rejects.toThrow("Only students");
});

test("a removed student loses the class, group and chats, and can't rejoin until allowed", async () => {
  await joinClass(db, ana, code);
  const group = await createGroup(db, ana, classId, "Fake Group");
  const chats = [await openClassChat(db, ana, classId), await openGroupChat(db, ana, group)];
  await removeStudent(db, teacher, classId, ana);
  expect(await getClass(db, ana, classId)).toBeUndefined();
  for (const c of chats) await expect(readMessages(db, ana, c)).rejects.toThrow("not a member");
  await expect(joinClass(db, ana, code)).rejects.toThrow("Your teacher removed you");
  expect(await getTaught(db, teacher, classId)).toMatchObject({ roster: [], removed: [{ id: ana }] });

  await allowBack(db, teacher, classId, ana);
  await joinClass(db, ana, code);
  expect((await getTaught(db, teacher, classId))!).toMatchObject({ roster: [{ id: ana, group_name: null }], removed: [] });
});

test("only the class's own teacher can see or manage it", async () => {
  await joinClass(db, ana, code);
  for (const other of [rival, ana]) {
    expect(await getTaught(db, other, classId)).toBeUndefined();
    await expect(removeStudent(db, other, classId, ana)).rejects.toThrow("don't teach");
    await expect(allowBack(db, other, classId, ana)).rejects.toThrow("don't teach");
    await expect(changeCode(db, other, classId)).rejects.toThrow("don't teach");
  }
  await expect(openClassChat(db, rival, classId)).rejects.toThrow("not a member");
  await expect(openDirectChat(db, rival, ana)).rejects.toThrow("in your classes");
  await expect(removeStudent(db, teacher, classId, rival)).rejects.toThrow("isn't in this class");
});

test("changing the code shuts out the old one and keeps the students", async () => {
  await joinClass(db, ana, code);
  await changeCode(db, teacher, classId);
  await expect(joinClass(db, await student(), code)).rejects.toThrow("No class at your school uses that code");
  const now = (await getTaught(db, teacher, classId))!;
  expect(now.code).not.toBe(code);
  expect(now.roster).toHaveLength(1);
});

test("teacher and student can message each other and share the class chat", async () => {
  await joinClass(db, ana, code);
  const direct = await openDirectChat(db, teacher, ana);
  expect(await openDirectChat(db, ana, teacher)).toBe(direct);
  await sendMessage(db, teacher, direct, "See me after class");
  expect((await readMessages(db, ana, direct))[0]).toMatchObject({ sender: "Ms. Fake Teacher" });
  const chat = await openClassChat(db, teacher, classId);
  await sendMessage(db, ana, chat, "Good morning");
  expect((await listConversations(db, teacher)).find((c) => c.id === chat)).toMatchObject({ unread: 1 });
});

test("a teacher reads their class's group chats without joining in, and nobody else's", async () => {
  await joinClass(db, ana, code);
  const group = await createGroup(db, ana, classId, "Fake Group");
  const chat = await openGroupChat(db, ana, group);
  await sendMessage(db, ana, chat, "Group plan");
  expect(await openGroupChat(db, teacher, group)).toBe(chat);
  expect(await getConversation(db, teacher, chat)).toMatchObject({ watching: true, leads: false });
  expect(await getConversation(db, ana, chat)).toMatchObject({ watching: false, watched: true, leads: true });
  expect((await readMessages(db, teacher, chat)).map((m) => m.body)).toEqual(["Group plan"]);
  const { id } = (await readMessages(db, ana, chat))[0];
  for (const no of [() => sendMessage(db, teacher, chat, "hi"), () => react(db, teacher, chat, id, "👍"), () => deleteMessage(db, teacher, chat, id), () => pickSomeone(db, teacher, chat)])
    await expect(no()).rejects.toThrow("not write in it");
  // It isn't one of the teacher's own chats, so it doesn't notify them.
  await sendMessage(db, ana, chat, "More");
  expect((await unreadSummary(db, teacher)).unread).toBe(0);
  expect((await listConversations(db, teacher)).map((c) => c.id)).not.toContain(chat);
  await expect(openGroupChat(db, rival, group)).rejects.toThrow("not a member");
  await expect(readMessages(db, rival, chat)).rejects.toThrow("not a member");
});

test("the number of waiting messages counts up, names the newest, and clears on reading", async () => {
  await joinClass(db, ana, code);
  const chat = await openDirectChat(db, ana, teacher);
  expect(await unreadSummary(db, teacher)).toEqual({ unread: 0, latest: null });
  await sendMessage(db, ana, chat, "one");
  await sendMessage(db, ana, chat, "two");
  const now = await unreadSummary(db, teacher);
  expect(now).toMatchObject({ unread: 2, latest: { id: chat, kind: "direct" } });
  expect(now.latest!.sender).toBe(now.latest!.title);
  expect((await unreadSummary(db, ana)).unread).toBe(0);
  expect((await unreadSummary(db, teacher, chat)).unread).toBe(0);
  await readMessages(db, teacher, chat);
  expect((await unreadSummary(db, teacher)).unread).toBe(0);
  await sendMessage(db, teacher, chat, "reply");
  expect((await unreadSummary(db, ana)).unread).toBe(1);
});

test("a teacher makes groups and moves students between them", async () => {
  await joinClass(db, ana, code);
  await createClassGroup(db, teacher, classId, "  Project   A ", 2);
  await createClassGroup(db, teacher, classId, "Project B", 2);
  await expect(createClassGroup(db, teacher, classId, "project a", 5)).rejects.toThrow("already has a group");
  for (const size of [1, 51, 2.5, NaN]) await expect(createClassGroup(db, teacher, classId, "Odd", size)).rejects.toThrow("2 to 50");
  const groups = async () => (await getTaught(db, teacher, classId))!.groups;
  const [a, b] = await groups();
  expect(a).toMatchObject({ name: "Project A", members: 0, max_members: 2 });

  await setGroup(db, teacher, classId, ana, a.id);
  await setGroup(db, teacher, classId, ana, b.id);
  expect((await groups()).map((g) => g.members)).toEqual([0, 1]);
  await setGroup(db, teacher, classId, ana, 0);
  expect((await groups()).map((g) => g.members)).toEqual([0, 0]);

  // Students can also join it themselves, and the limit holds for both.
  await joinGroup(db, ana, a.id);
  const [ben, cy] = [await student(), await student()];
  for (const s of [ben, cy]) await joinClass(db, s, code);
  await setGroup(db, teacher, classId, ben, a.id);
  await expect(setGroup(db, teacher, classId, cy, a.id)).rejects.toThrow("full");
  await setGroup(db, teacher, classId, ben, a.id);
});

test("deleting a group a student made takes its chat but keeps its members in the class", async () => {
  await joinClass(db, ana, code);
  const group = await createGroup(db, ana, classId, "Fake Group");
  const [classChat, groupChat] = [await openClassChat(db, ana, classId), await openGroupChat(db, ana, group)];
  await sendMessage(db, ana, classChat, "to the class");
  await sendMessage(db, ana, groupChat, "to the group");
  await deleteGroup(db, teacher, classId, group);
  expect(await getTaught(db, teacher, classId)).toMatchObject({ groups: [], roster: [{ id: ana, group_name: null }], messages: 1 });
  await expect(readMessages(db, ana, groupChat)).rejects.toThrow("not a member");
  expect(await db.query("select 1 from messages where body = 'to the group'")).toEqual([]);
  await createGroup(db, ana, classId, "Fake Group");

  await deleteClassChat(db, teacher, classId);
  expect(await readMessages(db, ana, classChat)).toEqual([]);
});

test("nobody can manage groups outside their own class", async () => {
  await joinClass(db, ana, code);
  const group = await createGroup(db, ana, classId, "Fake Group");
  const rivalClass = await createClass(db, rival, "Fake Chemistry", "");
  for (const other of [ana, rival]) {
    await expect(createClassGroup(db, other, classId, "Sneaky", 5)).rejects.toThrow("don't teach");
    await expect(deleteGroup(db, other, classId, group)).rejects.toThrow("don't teach");
    await expect(setGroup(db, other, classId, ana, 0)).rejects.toThrow("don't teach");
    await expect(deleteClassChat(db, other, classId)).rejects.toThrow("don't teach");
  }
  // Owning some class doesn't reach another class's group or students.
  await expect(deleteGroup(db, rival, rivalClass, group)).rejects.toThrow("isn't in this class");
  await expect(setGroup(db, rival, rivalClass, ana, group)).rejects.toThrow("isn't in this class");
  expect((await getTaught(db, teacher, classId))!.groups).toHaveLength(1);
});
