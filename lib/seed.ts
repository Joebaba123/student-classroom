import type { Db } from "./db";

// Everyone and everything here is invented.
const CLASSES = [
  { code: "MATH-7K2", name: "General Mathematics", teacher: "Ms. Lark Sampleton", schedule: "Mon & Wed, 8:00 AM" },
  { code: "SCI-4QX", name: "Earth Science", teacher: "Mr. Basil Mockridge", schedule: "Tue & Thu, 9:30 AM" },
  { code: "ENG-9TB", name: "Creative Writing", teacher: "Ms. Wren Testwell", schedule: "Fri, 10:00 AM" },
  { code: "ICT-3HV", name: "Intro to Programming", teacher: "Mr. Onyx Placeholder", schedule: "Wed & Fri, 1:00 PM" },
];
const STUDENTS = [
  { no: "SC-AAAA22", name: "Pixel Santos-Demo" },
  { no: "SC-BBBB33", name: "Mango Fakerson" },
  { no: "SC-CCCC44", name: "Juniper Exampleza" },
  { no: "SC-DDDD55", name: "Comet Dela Test" },
];
const GROUPS = ["Team Kalabaw", "Team Agila"];
const CHAT = [
  { from: 0, body: "Hi everyone! Has anybody started the group work?" },
  { from: 1, body: "Not yet. Team Agila still has space if you need a group." },
];

/** Adds the made-up classes and classmates to an empty site. Later runs do nothing, so deleted ones stay deleted. */
export async function seed(db: Db): Promise<void> {
  await db.tx(async (q) => {
    if ((await q.query("select 1 from students limit 1")).length) return;
    // Seeded students have no usable password, so nobody can sign in as them.
    for (const s of STUDENTS)
      await q.query(
        "insert into students (student_no, name, password_hash) values ($1, $2, '!') on conflict do nothing",
        [s.no, s.name],
      );
    const people = await q.query<{ id: number }>(
      "select id from students where student_no = any($1) order by student_no",
      [STUDENTS.map((s) => s.no)],
    );
    for (const c of CLASSES) {
      const [created] = await q.query<{ id: number }>(
        "insert into classes (code, name, teacher, schedule) values ($1, $2, $3, $4) on conflict do nothing returning id",
        [c.code, c.name, c.teacher, c.schedule],
      );
      if (!created) continue;
      for (const p of people)
        await q.query("insert into enrollments (class_id, student_id) values ($1, $2)", [created.id, p.id]);
      for (const [i, name] of GROUPS.entries()) {
        const [g] = await q.query<{ id: number }>(
          "insert into groups (class_id, name) values ($1, $2) returning id",
          [created.id, name],
        );
        await q.query("insert into group_members (class_id, student_id, group_id) values ($1, $2, $3)", [
          created.id, people[i].id, g.id,
        ]);
      }
      const [chat] = await q.query<{ id: number }>(
        "insert into conversations (class_id) values ($1) returning id",
        [created.id],
      );
      for (const m of CHAT)
        await q.query("insert into messages (conversation_id, sender_id, body) values ($1, $2, $3)", [
          chat.id, people[m.from].id, m.body,
        ]);
    }
  });
}
