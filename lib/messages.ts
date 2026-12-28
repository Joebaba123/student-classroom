import type { Db, Queryable } from "./db";
import { UserError } from "./errors";

export interface Message {
  id: number;
  sender_id: number;
  sender: string;
  body: string;
  created_at: string;
}
export interface Conversation {
  id: number;
  kind: "class" | "group" | "direct";
  title: string;
  subtitle: string;
}
export interface ConversationSummary extends Conversation {
  last_body: string | null;
  last_sender: string | null;
  unread: number;
}

const PAGE = 50;

// The single rule for who may read or write a conversation: $1 is the student.
const VISIBLE = `
  select v.id,
    case when v.class_id is not null then 'class' when v.group_id is not null then 'group' else 'direct' end as kind,
    coalesce(c.name, g.name, other.name) as title,
    case when v.class_id is not null then 'Class chat' when v.group_id is not null then gc.name || ' group'
      else 'Direct message' end as subtitle
  from conversations v
  left join classes c on c.id = v.class_id
  left join groups g on g.id = v.group_id
  left join classes gc on gc.id = g.class_id
  left join students other on other.id = case when v.student_a = $1 then v.student_b else v.student_a end
  where v.student_a = $1 or v.student_b = $1
    or exists (select 1 from enrollments e where e.class_id = v.class_id and e.student_id = $1)
    or c.teacher_id = $1
    or exists (select 1 from group_members m where m.group_id = v.group_id and m.student_id = $1)`;

/** Undefined when it doesn't exist or the student isn't part of it. */
export async function getConversation(q: Queryable, studentId: number, id: number): Promise<Conversation | undefined> {
  const [found] = await q.query<Conversation>(`select * from (${VISIBLE}) t where id = $2`, [studentId, id]);
  return found;
}

export function listConversations(db: Db, studentId: number): Promise<ConversationSummary[]> {
  return db.query<ConversationSummary>(
    `select t.*, last.body as last_body, last.sender as last_sender,
       (select count(*)::int from messages m where m.conversation_id = t.id and m.sender_id <> $1
          and m.id > coalesce(r.last_message_id, 0)) as unread
     from (${VISIBLE}) t
     left join conversation_reads r on r.conversation_id = t.id and r.student_id = $1
     left join lateral (
       select m.id, m.body, s.name as sender from messages m join students s on s.id = m.sender_id
       where m.conversation_id = t.id order by m.id desc limit 1
     ) last on true
     order by last.id desc nulls last, t.id`,
    [studentId],
  );
}

async function findOrCreate(db: Db, studentId: number, column: "class_id" | "group_id", id: number): Promise<number> {
  const member = await db.query(
    column === "class_id"
      ? `select 1 from enrollments where class_id = $1 and student_id = $2
         union all select 1 from classes where id = $1 and teacher_id = $2`
      : "select 1 from group_members where group_id = $1 and student_id = $2",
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
     limit 1`,
    [studentId, otherId],
  );
  if (!shared.length) throw new UserError("You can only message people in your classes.");
  const pair = [Math.min(studentId, otherId), Math.max(studentId, otherId)];
  await db.query("insert into conversations (student_a, student_b) values ($1, $2) on conflict do nothing", pair);
  const [row] = await db.query<{ id: number }>(
    "select id from conversations where student_a = $1 and student_b = $2",
    pair,
  );
  return row.id;
}

/** The latest messages, or those after `afterId`, oldest first. Marks them as read. */
export async function readMessages(db: Db, studentId: number, conversationId: number, afterId = 0): Promise<Message[]> {
  if (!(await getConversation(db, studentId, conversationId))) throw new UserError("You're not a member of that chat.");
  // After a gap, take the oldest unseen page so that polling catches up in order.
  const direction = afterId ? "asc" : "desc";
  const rows = await db.query<Omit<Message, "created_at"> & { created_at: Date }>(
    `select m.id, m.sender_id, s.name as sender, m.body, m.created_at
     from messages m join students s on s.id = m.sender_id
     where m.conversation_id = $1 and m.id > $2 order by m.id ${direction} limit ${PAGE}`,
    [conversationId, afterId],
  );
  if (!afterId) rows.reverse();
  const newest = rows.at(-1);
  if (newest)
    await db.query(
      `insert into conversation_reads (conversation_id, student_id, last_message_id) values ($1, $2, $3)
       on conflict (conversation_id, student_id)
       do update set last_message_id = greatest(conversation_reads.last_message_id, excluded.last_message_id)`,
      [conversationId, studentId, newest.id],
    );
  return rows.map((m) => ({ ...m, created_at: m.created_at.toISOString() }));
}

export async function sendMessage(db: Db, studentId: number, conversationId: number, rawBody: string): Promise<void> {
  const body = rawBody.trim();
  if (!body) throw new UserError("Write a message first.");
  if (body.length > 2000) throw new UserError("Keep messages under 2,000 characters.");
  await db.tx(async (q) => {
    // Sends to one chat take turns, so message ids appear in order and a poll
    // for "everything after id N" can't skip one that commits late.
    await q.query("select id from conversations where id = $1 for update", [conversationId]);
    if (!(await getConversation(q, studentId, conversationId))) throw new UserError("You're not a member of that chat.");
    const [{ n }] = await q.query<{ n: number }>(
      "select count(*)::int as n from messages where sender_id = $1 and created_at > now() - interval '10 seconds'",
      [studentId],
    );
    if (n >= 10) throw new UserError("You're sending messages very quickly. Wait a few seconds.");
    await q.query("insert into messages (conversation_id, sender_id, body) values ($1, $2, $3)", [
      conversationId, studentId, body,
    ]);
  });
}
