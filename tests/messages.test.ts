import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { createGroup, joinClass, joinGroup, leaveGroup } from "../lib/classes";
import type { Db } from "../lib/db";
import {
  deleteMessage, getConversation, listConversations, listStaff, openClassChat, openDirectChat, openGroupChat, pickSomeone, react, readChat,
  readMessages, sendMessage, sendPoll, setPinned, vote,
} from "../lib/messages";
import { addSchool } from "../lib/schools";
import { createClass, getTaught } from "../lib/teaching";
import { register, testDb } from "./helpers";

let db: Db;
let ana: number, ben: number, outsider: number, classId: number;
beforeAll(async () => void (db = await testDb()));
beforeEach(async () => {
  [ana, ben, outsider] = await Promise.all(
    ["Fake Ana", "Fake Ben", "Fake Outsider"].map(async (n) => (await register(db, n, "plum-river-9")).id),
  );
  classId = (await joinClass(db, ana, "MATH-7K2")).id;
  await joinClass(db, ben, "MATH-7K2");
});
afterAll(() => db.close());

test("classmates talk in the class chat, and unread counts follow", async () => {
  const chat = await openClassChat(db, ana, classId);
  await readMessages(db, ben, chat);
  await sendMessage(db, ana, chat, "  Hello class  ");
  const unread = async (who: number) => (await listConversations(db, who)).find((c) => c.id === chat)!.unread;
  expect(await unread(ben)).toBe(1);
  expect((await readMessages(db, ben, chat)).at(-1)).toMatchObject({ body: "Hello class", sender: "Fake Ana" });
  expect(await unread(ben)).toBe(0);
});

test("polling returns only what came after the last message", async () => {
  const chat = await openDirectChat(db, ana, ben);
  await sendMessage(db, ana, chat, "one");
  const [one] = await readMessages(db, ben, chat);
  await sendMessage(db, ana, chat, "two");
  expect((await readMessages(db, ben, chat, one.id)).map((m) => m.body)).toEqual(["two"]);
});

test("both sides of a direct chat share one conversation, private to them", async () => {
  const chat = await openDirectChat(db, ana, ben);
  expect(await openDirectChat(db, ben, ana)).toBe(chat);
  expect((await getConversation(db, ana, chat))!.title).toBe("Fake Ben");
  expect((await getConversation(db, ben, chat))!.title).toBe("Fake Ana");
  await joinClass(db, outsider, "MATH-7K2");
  await expect(readMessages(db, outsider, chat)).rejects.toThrow("not a member");
  await expect(sendMessage(db, outsider, chat, "hi")).rejects.toThrow("not a member");
  expect((await listConversations(db, outsider)).map((c) => c.id)).not.toContain(chat);
});

test("direct messages need a shared class", async () => {
  await expect(openDirectChat(db, outsider, ana)).rejects.toThrow("in your classes");
  await expect(openDirectChat(db, ana, ana)).rejects.toThrow("in your classes");
});

test("class chat is closed to students outside the class", async () => {
  const chat = await openClassChat(db, ana, classId);
  await expect(openClassChat(db, outsider, classId)).rejects.toThrow("not a member");
  await expect(readMessages(db, outsider, chat)).rejects.toThrow("not a member");
});

test("group chat opens on joining and closes on leaving", async () => {
  const group = await createGroup(db, ana, classId, `G${ana}`);
  const chat = await openGroupChat(db, ana, group);
  await expect(readMessages(db, ben, chat)).rejects.toThrow("not a member");
  await joinGroup(db, ben, group);
  await sendMessage(db, ben, chat, "I'm in");
  await leaveGroup(db, ben, group);
  await expect(readMessages(db, ben, chat)).rejects.toThrow("not a member");
  expect(await readMessages(db, ana, chat)).toHaveLength(1);
});

test("empty, huge and rapid-fire messages are refused", async () => {
  const chat = await openDirectChat(db, ana, ben);
  await expect(sendMessage(db, ana, chat, "   ")).rejects.toThrow("Write a message");
  await expect(sendMessage(db, ana, chat, "x".repeat(2001))).rejects.toThrow("2,000");
  for (let i = 0; i < 10; i++) await sendMessage(db, ana, chat, `m${i}`);
  await expect(sendMessage(db, ana, chat, "m10")).rejects.toThrow("quickly");
});

async function groupChat() {
  const group = await createGroup(db, ana, classId, `Fun ${ana}`);
  await joinGroup(db, ben, group);
  return openGroupChat(db, ana, group);
}
const lastOf = async (who: number, chat: number) => (await readMessages(db, who, chat)).at(-1)!;

test("anyone can write to their own school's staff, but not to another school's", async () => {
  const teacher = (await register(db, "Ms. Fake Contact", "plum-river-9", "teacher")).id;
  const head = (await register(db, "Head Fake Contact", "plum-river-9", "principal")).id;
  const admin = (await register(db, "Admin Fake", "plum-river-9", "admin")).id;
  const other = await addSchool(db, admin, `Fake Far ${ana}`);
  const far = (await register(db, "Ms. Far", "plum-river-9", "teacher", other.id)).id;
  const staff = (await listStaff(db, outsider)).map((s) => s.id);
  expect(staff).toEqual(expect.arrayContaining([teacher, head]));
  expect(staff).not.toContain(far);
  expect((await listStaff(db, outsider, "ms. fake con")).map((s) => s.id)).toContain(teacher);
  const chat = await openDirectChat(db, outsider, teacher);
  expect(await getConversation(db, outsider, chat)).toMatchObject({ subtitle: "Teacher", other_role: "teacher" });
  await sendMessage(db, outsider, chat, "Good day");
  expect(await lastOf(teacher, chat)).toMatchObject({ body: "Good day" });
  // Private: not even the principal can open it.
  await expect(readMessages(db, head, chat)).rejects.toThrow("not a member");
  await openDirectChat(db, outsider, head);
  await openDirectChat(db, head, ana);
  for (const [from, to] of [[outsider, far], [far, teacher], [outsider, admin], [admin, teacher], [teacher, ana], [head, head]])
    await expect(openDirectChat(db, from, to)).rejects.toThrow("only message");
});

test("reactions, votes and pins reach an open chat, and undo", async () => {
  const chat = await groupChat();
  await sendPoll(db, ana, chat, " Meet when? ", ["Friday", " Saturday ", ""]);
  const poll = await lastOf(ben, chat);
  expect(poll).toMatchObject({ kind: "poll", body: "Meet when?", choices: [{ text: "Friday", votes: 0, mine: false }, { text: "Saturday", votes: 0, mine: false }] });
  const { revision } = await readChat(db, ben, chat);
  expect((await readChat(db, ben, chat, poll.id, revision)).messages).toEqual([]);
  await vote(db, ana, chat, poll.id, 1);
  await vote(db, ana, chat, poll.id, 2);
  await vote(db, ben, chat, poll.id, 2);
  await react(db, ana, chat, poll.id, "🎉");
  await setPinned(db, ben, chat, poll.id, true);
  const update = await readChat(db, ben, chat, poll.id, revision);
  expect(update.messages).toHaveLength(1);
  expect(update.messages[0]).toMatchObject({
    pinned: true, reactions: [{ emoji: "🎉", names: ["Fake Ana"], mine: false }],
    choices: [{ text: "Friday", votes: 0, mine: false }, { text: "Saturday", votes: 2, mine: true }],
  });
  expect(update.pinned.map((p) => p.id)).toEqual([poll.id]);
  await react(db, ana, chat, poll.id, "🎉");
  await setPinned(db, ana, chat, poll.id, false);
  expect(await lastOf(ana, chat)).toMatchObject({ pinned: false, reactions: [] });
  await expect(vote(db, ana, chat, poll.id, 3)).rejects.toThrow("isn't a choice");
  await expect(react(db, ana, chat, poll.id, "<b>")).rejects.toThrow("from the list");
  for (const bad of [["One"], ["Same", "same"], Array(7).fill(0).map(String)]) await expect(sendPoll(db, ana, chat, "Q", bad)).rejects.toThrow("hoices");
});

test("a deleted message is really erased, also where it was quoted or pinned", async () => {
  const chat = await groupChat();
  await sendMessage(db, ana, chat, "made-up secret");
  const secret = await lastOf(ana, chat);
  await sendMessage(db, ben, chat, "About that", secret.id);
  await setPinned(db, ana, chat, secret.id, true);
  const before = await readChat(db, ben, chat);
  expect(before.messages.at(-1)!.reply).toMatchObject({ body: "made-up secret", sender: "Fake Ana" });
  await expect(deleteMessage(db, ben, chat, secret.id)).rejects.toThrow("your own");
  await deleteMessage(db, ana, chat, secret.id);
  const after = await readChat(db, ben, chat, before.messages.at(-1)!.id, before.revision);
  expect(after.messages.map((m) => [m.deleted, m.reply?.body])).toEqual([[true, undefined], [false, "Message deleted"]]);
  expect(after.pinned).toEqual([]);
  expect(await db.query("select 1 from messages where body like '%made-up secret%'")).toEqual([]);
  await expect(react(db, ben, chat, secret.id, "👍")).rejects.toThrow("was deleted");
});

test("a random pick is a member, and typing one doesn't fake it", async () => {
  const chat = await groupChat();
  await pickSomeone(db, ana, chat);
  const pick = await lastOf(ben, chat);
  expect(pick.kind).toBe("pick");
  expect(["Fake Ana", "Fake Ben"]).toContain(pick.body);
  await sendMessage(db, ben, chat, "Fake Ana");
  expect((await lastOf(ana, chat)).kind).toBe("text");
  await expect(pickSomeone(db, ana, await openDirectChat(db, ana, ben))).rejects.toThrow("class and group");
});

test("in a class chat only the teacher runs polls, pins and picks, and can delete any message", async () => {
  const teacher = (await register(db, "Ms. Fake Lead", "plum-river-9", "teacher")).id;
  const cls = await createClass(db, teacher, "Fake Leading", "");
  await joinClass(db, ana, (await getTaught(db, teacher, cls))!.code);
  const chat = await openClassChat(db, ana, cls);
  await sendMessage(db, ana, chat, "hello");
  const { id } = await lastOf(ana, chat);
  for (const no of [() => sendPoll(db, ana, chat, "Q", ["a", "b"]), () => pickSomeone(db, ana, chat), () => setPinned(db, ana, chat, id, true)])
    await expect(no()).rejects.toThrow("only the teacher");
  await setPinned(db, teacher, chat, id, true);
  await pickSomeone(db, teacher, chat);
  expect((await lastOf(teacher, chat)).body).toBe("Fake Ana");
  await deleteMessage(db, teacher, chat, id);
});

test("a chat's messages can't be reached through another chat", async () => {
  const mine = await openDirectChat(db, ana, ben);
  await sendMessage(db, ana, mine, "private words");
  const { id } = await lastOf(ana, mine);
  const elsewhere = await openDirectChat(db, outsider, (await register(db, "Ms. Fake Else", "plum-river-9", "teacher")).id);
  await expect(react(db, outsider, elsewhere, id, "👍")).rejects.toThrow("was deleted");
  await expect(vote(db, outsider, elsewhere, id, 1)).rejects.toThrow("was deleted");
  await expect(react(db, outsider, mine, id, "👍")).rejects.toThrow("not a member");
  await sendMessage(db, outsider, elsewhere, "quote", id);
  expect((await lastOf(outsider, elsewhere)).reply).toBeNull();
});

test("messages saved by the previous version still arrive", async () => {
  const chat = await openDirectChat(db, ana, ben);
  await sendMessage(db, ana, chat, "new version");
  const { messages, revision } = await readChat(db, ben, chat);
  await db.query("insert into messages (conversation_id, sender_id, body) values ($1, $2, 'old version')", [chat, ana]);
  expect((await readChat(db, ben, chat, messages.at(-1)!.id, revision)).messages.map((m) => m.body)).toEqual(["old version"]);
});
