import type { Db, Queryable } from "./db";
import type { Role } from "./accounts";
import { MAX_CHOICES, MAX_PINS, REACTIONS } from "./chatkit";
import { UserError } from "./errors";

export interface Message {
  id: number;
  sender_id: number;
  sender: string;
  body: string;
  created_at: string;
  /** "pick" is a name the server chose at random, so nobody can fake one by typing. */
  kind: "text" | "poll" | "pick";
  deleted: boolean;
  pinned: boolean;
  reply: { id: number; sender: string; body: string } | null;
  reactions: { emoji: string; names: string[]; mine: boolean }[];
  /** For polls: each choice with its votes. */
  choices: { text: string; votes: number; mine: boolean }[] | null;
}
/** What an open chat needs to stay up to date. */
export interface ChatUpdate {
  messages: Message[];
  pinned: { id: number; sender: string; body: string }[];
  revision: number;
}
export interface Conversation {
  id: number;
  kind: "class" | "group" | "direct";
  title: string;
  subtitle: string;
  /** Whether this person may pin, start polls and pick names: everyone, except in a class chat, where it is the teacher. */
  leads: boolean;
  /** For direct chats. */
  other_role: Role | null;
  /** A group chat seen by the class's teacher, who can read it but isn't in it. */
  watching: boolean;
  /** A group chat whose class has a teacher who can read it. Its members are told. */
  watched: boolean;
}
export interface ConversationSummary extends Conversation {
  last_body: string | null;
  last_sender: string | null;
  last_at: Date | null;
  unread: number;
}

const PAGE = 50;

// The single rule for who may read a conversation: $1 is the student. They may
// also write in it, unless they are only watching.
const VISIBLE = `
  select v.id,
    case when v.class_id is not null then 'class' when v.group_id is not null then 'group' else 'direct' end as kind,
    coalesce(c.name, g.name, other.name) as title,
    case when v.class_id is not null then 'Class chat' when v.group_id is not null then gc.name || ' group'
      when other.role = 'student' then coalesce(nullif(concat_ws(' · ', other.year_level, op.short), ''), 'Student')
      else initcap(other.role) end as subtitle,
    coalesce(c.teacher_id = $1, v.class_id is null and gc.teacher_id is distinct from $1) as leads, other.role as other_role,
    coalesce(gc.teacher_id = $1, false) as watching, gc.teacher_id is not null as watched
  from conversations v
  left join classes c on c.id = v.class_id
  left join groups g on g.id = v.group_id
  left join classes gc on gc.id = g.class_id
  left join students other on other.id = case when v.student_a = $1 then v.student_b else v.student_a end
  left join programs op on op.id = other.program_id
  where v.student_a = $1 or v.student_b = $1
    or exists (select 1 from enrollments e where e.class_id = v.class_id and e.student_id = $1)
    or c.teacher_id = $1 or gc.teacher_id = $1
    or exists (select 1 from group_members m where m.group_id = v.group_id and m.student_id = $1)`;

/** Undefined when it doesn't exist or the student isn't part of it. */
export async function getConversation(q: Queryable, studentId: number, id: number): Promise<Conversation | undefined> {
  const [found] = await q.query<Conversation>(`select * from (${VISIBLE}) t where id = $2`, [studentId, id]);
  return found;
}

export function listConversations(db: Db, studentId: number): Promise<ConversationSummary[]> {
  return db.query<ConversationSummary>(
    `select t.*, last.body as last_body, last.sender as last_sender, last.created_at as last_at,
       (select count(*)::int from messages m where m.conversation_id = t.id and m.sender_id <> $1
          and m.id > coalesce(r.last_message_id, 0)) as unread
     from (${VISIBLE}) t
     left join conversation_reads r on r.conversation_id = t.id and r.student_id = $1
     left join lateral (
       select m.id, m.body, m.created_at, s.name as sender from messages m join students s on s.id = m.sender_id
       where m.conversation_id = t.id order by m.id desc limit 1
     ) last on true
     where not t.watching
     order by last.id desc nulls last, t.id`,
    [studentId],
  );
}

export interface UnreadSummary {
  unread: number;
  latest: { id: number; message: number; kind: Conversation["kind"]; title: string; sender: string } | null;
}

/** How many messages wait for this person, and the newest. Leaves out one chat, and groups a teacher only watches. */
export async function unreadSummary(db: Db, studentId: number, exceptId = 0): Promise<UnreadSummary> {
  const rows = await db.query<NonNullable<UnreadSummary["latest"]> & { unread: number }>(
    `select t.id, m.id as message, t.kind, t.title, s.name as sender, (count(*) over ())::int as unread
     from (${VISIBLE}) t
     left join conversation_reads r on r.conversation_id = t.id and r.student_id = $1
     join messages m on m.conversation_id = t.id and m.sender_id <> $1 and m.id > coalesce(r.last_message_id, 0)
     join students s on s.id = m.sender_id
     where not t.watching and t.id <> $2 order by m.id desc limit 1`,
    [studentId, exceptId],
  );
  if (!rows.length) return { unread: 0, latest: null };
  const { unread, ...latest } = rows[0];
  return { unread, latest };
}

async function findOrCreate(db: Db, studentId: number, column: "class_id" | "group_id", id: number): Promise<number> {
  const member = await db.query(
    column === "class_id"
      ? `select 1 from enrollments where class_id = $1 and student_id = $2
         union all select 1 from classes where id = $1 and teacher_id = $2`
      : `select 1 from group_members where group_id = $1 and student_id = $2
         union all select 1 from groups g join classes c on c.id = g.class_id where g.id = $1 and c.teacher_id = $2`,
    [id, studentId],
  );
  if (!member.length) throw new UserError("You're not a member of that chat.");
  await db.query(`insert into conversations (${column}) values ($1) on conflict do nothing`, [id]);
  const [row] = await db.query<{ id: number }>(`select id from conversations where ${column} = $1`, [id]);
  return row.id;
}

export const openClassChat = (db: Db, studentId: number, classId: number) =>
  findOrCreate(db, studentId, "class_id", classId);
export const openGroupChat = (db: Db, studentId: number, groupId: number) =>
  findOrCreate(db, studentId, "group_id", groupId);

export async function openDirectChat(db: Db, studentId: number, otherId: number): Promise<number> {
  const shared = await db.query(
    `select 1 from enrollments a join enrollments b on b.class_id = a.class_id
     where a.student_id = $1 and b.student_id = $2 and a.student_id <> b.student_id
     union all
     select 1 from enrollments e join classes c on c.id = e.class_id
     where (c.teacher_id = $1 and e.student_id = $2) or (c.teacher_id = $2 and e.student_id = $1)
     union all
     -- Anyone may write to the staff of their own school, and the principal to anyone in it.
     select 1 from students a join students b on b.school_id = a.school_id
     where a.id = $1 and b.id = $2 and a.id <> b.id and a.approval = 'approved' and b.approval = 'approved' and (b.role in ('teacher', 'principal') or a.role = 'principal')
     limit 1`,
    [studentId, otherId],
  );
  if (!shared.length) throw new UserError("You can only message people in your classes, and your school's teachers and principal.");
  const pair = [Math.min(studentId, otherId), Math.max(studentId, otherId)];
  await db.query("insert into conversations (student_a, student_b) values ($1, $2) on conflict do nothing", pair);
  const [row] = await db.query<{ id: number }>(
    "select id from conversations where student_a = $1 and student_b = $2",
    pair,
  );
  return row.id;
}

export interface Contact { id: number; name: string; role: "teacher" | "principal"; classes: string[] }

/** The teachers and principals at this person's school. */
export function listStaff(db: Db, personId: number, search = ""): Promise<Contact[]> {
  return db.query<Contact>(
    `select s.id, s.name, s.role, array(select c.name from classes c where c.teacher_id = s.id order by c.name) as classes
     from students me join students s on s.school_id = me.school_id
     where me.id = $1 and s.id <> me.id and s.role in ('teacher', 'principal') and s.approval = 'approved' and s.name ilike $2
     order by s.role, s.name, s.id limit 200`,
    [personId, `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`],
  );
}

const NOT_MEMBER = "You're not a member of that chat.";

/**
 * The latest messages, or those after `afterId`, oldest first. Given the last
 * `revision` seen, also those that changed since. Marks them as read.
 */
export async function readChat(db: Db, studentId: number, conversationId: number, afterId = 0, since?: number): Promise<ChatUpdate> {
  if (!(await getConversation(db, studentId, conversationId))) throw new UserError(NOT_MEMBER);
  // Read before the messages: a change made in between is then sent twice, not missed.
  const [chat] = await db.query<{ revision: number }>("select revision from conversations where id = $1", [conversationId]);
  if (!chat) throw new UserError(NOT_MEMBER);
  // After a gap, take the oldest unseen page so that polling catches up in order.
  const direction = afterId ? "asc" : "desc";
  const [rows, pinned] = await Promise.all([
    db.query<Omit<Message, "created_at"> & { created_at: Date }>(
      `select m.id, m.sender_id, s.name as sender, m.body, m.created_at, m.kind,
         m.deleted_at is not null as deleted, m.pinned_at is not null as pinned,
         case when r.id is not null then json_build_object('id', r.id, 'sender', rs.name, 'body', left(r.body, 120)) end as reply,
         coalesce((select json_agg(json_build_object('emoji', x.emoji, 'names', x.names, 'mine', x.mine) order by x.first_at, x.emoji)
           from (select e.emoji, array_agg(p.name order by e.created_at) as names, bool_or(e.student_id = $3) as mine, min(e.created_at) as first_at
             from message_reactions e join students p on p.id = e.student_id where e.message_id = m.id group by e.emoji) x), '[]') as reactions,
         case when m.kind = 'poll' and m.deleted_at is null then (
           select json_agg(json_build_object('text', o.text,
             'votes', (select count(*) from poll_votes v where v.message_id = m.id and v.choice = o.n),
             'mine', exists (select 1 from poll_votes v where v.message_id = m.id and v.choice = o.n and v.student_id = $3)) order by o.n)
           from unnest(m.poll_options) with ordinality as o(text, n)) end as choices
       from messages m join students s on s.id = m.sender_id
       left join messages r on r.id = m.reply_to left join students rs on rs.id = r.sender_id
       where m.id in (
         (select id from messages where conversation_id = $1 and id > $2 order by id ${direction} limit ${PAGE})
         union all
         select id from messages where conversation_id = $1 and id <= $2 and revision > $4
       ) order by m.id`,
      [conversationId, afterId, studentId, since ?? 2_147_483_647],
    ),
    db.query<ChatUpdate["pinned"][number]>(
      `select m.id, s.name as sender, left(m.body, 200) as body from messages m join students s on s.id = m.sender_id
       where m.conversation_id = $1 and m.pinned_at is not null order by m.pinned_at desc`,
      [conversationId],
    ),
  ]);
  const newest = rows.at(-1);
  if (newest)
    await db.query(
      `insert into conversation_reads (conversation_id, student_id, last_message_id) values ($1, $2, $3)
       on conflict (conversation_id, student_id)
       do update set last_message_id = greatest(conversation_reads.last_message_id, excluded.last_message_id)`,
      [conversationId, studentId, newest.id],
    );
  return { messages: rows.map((m) => ({ ...m, created_at: m.created_at.toISOString() })), pinned, revision: chat.revision };
}

export async function readMessages(db: Db, studentId: number, conversationId: number, afterId = 0): Promise<Message[]> {
  return (await readChat(db, studentId, conversationId, afterId)).messages;
}

/** Runs one change to a chat this person is in. `revision` is the number the change gets. */
function change<T>(db: Db, studentId: number, conversationId: number, fn: (q: Queryable, chat: Conversation, revision: number) => Promise<T>): Promise<T> {
  return db.tx(async (q) => {
    // This locks the chat, so changes to it take turns. Ids and revisions then
    // appear in order, and a poll for "everything after N" can't skip one that
    // commits late.
    const [row] = await q.query<{ revision: number }>("update conversations set revision = revision + 1 where id = $1 returning revision", [conversationId]);
    const chat = row && (await getConversation(q, studentId, conversationId));
    if (!chat) throw new UserError(NOT_MEMBER);
    if (chat.watching) throw new UserError("You can read this group's chat, but not write in it.");
    return fn(q, chat, row.revision);
  });
}

interface NewMessage { body: string; kind?: Message["kind"]; options?: string[]; replyTo?: number }

async function add(q: Queryable, studentId: number, conversationId: number, revision: number, m: NewMessage) {
  const [{ n }] = await q.query<{ n: number }>(
    "select count(*)::int as n from messages where sender_id = $1 and created_at > now() - interval '10 seconds'",
    [studentId],
  );
  if (n >= 10) throw new UserError("You're sending messages very quickly. Wait a few seconds.");
  await q.query(
    `insert into messages (conversation_id, sender_id, body, kind, poll_options, reply_to, revision)
     values ($1, $2, $3, $4, $5, (select id from messages where id = $6 and conversation_id = $1 and deleted_at is null), $7)`,
    [conversationId, studentId, m.body, m.kind ?? "text", m.options ?? null, m.replyTo ?? 0, revision],
  );
}

export async function sendMessage(db: Db, studentId: number, conversationId: number, rawBody: string, replyTo = 0): Promise<void> {
  const body = rawBody.trim();
  if (!body) throw new UserError("Write a message first.");
  if (body.length > 2000) throw new UserError("Keep messages under 2,000 characters.");
  await change(db, studentId, conversationId, (q, _, revision) => add(q, studentId, conversationId, revision, { body, replyTo }));
}

function requireLead(chat: Conversation) {
  if (chat.kind === "direct") throw new UserError("That only works in class and group chats.");
  if (!chat.leads) throw new UserError("In the class chat, only the teacher can do that.");
}

export async function sendPoll(db: Db, studentId: number, conversationId: number, rawQuestion: string, rawChoices: string[]): Promise<void> {
  const question = rawQuestion.trim();
  const options = rawChoices.map((c) => c.trim()).filter(Boolean);
  if (!question || question.length > 200) throw new UserError("Enter a question of 1 to 200 characters.");
  if (options.length < 2 || options.length > MAX_CHOICES) throw new UserError(`Give 2 to ${MAX_CHOICES} choices.`);
  if (options.some((o) => o.length > 80)) throw new UserError("Keep each choice under 80 characters.");
  if (new Set(options.map((o) => o.toLowerCase())).size < options.length) throw new UserError("Two choices are the same.");
  await change(db, studentId, conversationId, async (q, chat, revision) => {
    requireLead(chat);
    await add(q, studentId, conversationId, revision, { body: question, kind: "poll", options });
  });
}

/** Picks one student in the chat at random, for turns and tasks. */
export async function pickSomeone(db: Db, studentId: number, conversationId: number): Promise<void> {
  await change(db, studentId, conversationId, async (q, chat, revision) => {
    requireLead(chat);
    const [someone] = await q.query<{ name: string }>(
      `select s.name from conversations v
       left join enrollments e on e.class_id = v.class_id left join group_members m on m.group_id = v.group_id
       join students s on s.id = coalesce(e.student_id, m.student_id)
       where v.id = $1 order by random() limit 1`,
      [conversationId],
    );
    if (!someone) throw new UserError("There are no students here to pick from.");
    await add(q, studentId, conversationId, revision, { body: someone.name, kind: "pick" });
  });
}

/** Locks nothing itself: `change` already holds the chat. */
async function findMessage(q: Queryable, conversationId: number, messageId: number) {
  const [m] = await q.query<{ sender_id: number; kind: string; choices: number }>(
    `select sender_id, kind, coalesce(cardinality(poll_options), 0) as choices from messages
     where id = $1 and conversation_id = $2 and deleted_at is null`,
    [messageId, conversationId],
  );
  if (!m) throw new UserError("That message was deleted.");
  return m;
}

const touch = (q: Queryable, messageId: number, revision: number) =>
  q.query("update messages set revision = $2 where id = $1", [messageId, revision]);

/** Adds a reaction, or takes it back. */
export async function react(db: Db, studentId: number, conversationId: number, messageId: number, emoji: string): Promise<void> {
  if (!REACTIONS.includes(emoji)) throw new UserError("Choose a reaction from the list.");
  await change(db, studentId, conversationId, async (q, _, revision) => {
    await findMessage(q, conversationId, messageId);
    const key = [messageId, studentId, emoji];
    const gone = await q.query("delete from message_reactions where message_id = $1 and student_id = $2 and emoji = $3 returning emoji", key);
    if (!gone.length) await q.query("insert into message_reactions (message_id, student_id, emoji) values ($1, $2, $3)", key);
    await touch(q, messageId, revision);
  });
}

/** Votes in a poll, or moves the vote. `choice` counts from 1. */
export async function vote(db: Db, studentId: number, conversationId: number, messageId: number, choice: number): Promise<void> {
  await change(db, studentId, conversationId, async (q, _, revision) => {
    const m = await findMessage(q, conversationId, messageId);
    if (m.kind !== "poll" || !Number.isInteger(choice) || choice < 1 || choice > m.choices) throw new UserError("That isn't a choice in this poll.");
    await q.query(
      `insert into poll_votes (message_id, student_id, choice) values ($1, $2, $3)
       on conflict (message_id, student_id) do update set choice = excluded.choice`,
      [messageId, studentId, choice],
    );
    await touch(q, messageId, revision);
  });
}

/** Keeps a message at the top of the chat, or takes it down. */
export async function setPinned(db: Db, studentId: number, conversationId: number, messageId: number, pinned: boolean): Promise<void> {
  await change(db, studentId, conversationId, async (q, chat, revision) => {
    if (!chat.leads) requireLead(chat);
    await findMessage(q, conversationId, messageId);
    const others = await q.query("select 1 from messages where conversation_id = $1 and pinned_at is not null and id <> $2", [conversationId, messageId]);
    if (pinned && others.length >= MAX_PINS) throw new UserError(`A chat can have ${MAX_PINS} pinned messages. Unpin one first.`);
    await q.query("update messages set pinned_at = case when $2 then now() end, revision = $3 where id = $1", [messageId, pinned, revision]);
  });
}

/** Erases what a message says. People delete their own; a teacher can delete any in their class chat. */
export async function deleteMessage(db: Db, studentId: number, conversationId: number, messageId: number): Promise<void> {
  await change(db, studentId, conversationId, async (q, chat, revision) => {
    const m = await findMessage(q, conversationId, messageId);
    if (m.sender_id !== studentId && !(chat.kind === "class" && chat.leads)) throw new UserError("You can only delete your own messages.");
    await q.query("delete from message_reactions where message_id = $1", [messageId]);
    await q.query("delete from poll_votes where message_id = $1", [messageId]);
    await q.query(
      `update messages set body = 'Message deleted', kind = 'text', poll_options = null, reply_to = null, pinned_at = null,
         deleted_at = now(), revision = $2 where id = $1`,
      [messageId, revision],
    );
    // Replies quote it, so they change too.
    await q.query("update messages set revision = $2 where reply_to = $1", [messageId, revision]);
  });
}
