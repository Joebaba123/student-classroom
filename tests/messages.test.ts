import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { register } from "../lib/accounts";
import { createGroup, joinClass, joinGroup, leaveGroup } from "../lib/classes";
import type { Db } from "../lib/db";
import { getConversation, listConversations, openClassChat, openDirectChat, openGroupChat, readMessages, sendMessage } from "../lib/messages";
import { testDb } from "./helpers";

let db: Db;
let ana: number, ben: number, outsider: number, classId: number;
beforeAll(async () => void (db = await testDb()));
beforeEach(async () => {
  [ana, ben, outsider] = await Promise.all(
    ["Fake Ana", "Fake Ben", "Fake Outsider"].map(async (n) => (await register(db, n, "password1")).id),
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
