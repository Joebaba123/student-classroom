import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { Role } from "./accounts";
import type { Db, Queryable } from "./db";
import { UserError } from "./errors";
import { isLocal } from "./mail";
import { requireSupervisor } from "./supervising";

export type Picture = "id_card" | "selfie";
export const MAX_PICTURE = 1_500_000;
/** Pictures nobody looked at are deleted after this, and the person is asked again. */
export const KEEP_DAYS = 30;
export const REASONS = [
  "A picture is blurry or cut off",
  "The name on the ID is different from the account's name",
  "The face on the ID and in the selfie don't match",
  "That isn't a valid ID, or it has expired",
];

// The pictures are encrypted with a secret the database doesn't hold, so a copy of
// the database alone shows nobody's ID.
function key(): Buffer {
  const secret = process.env.ID_PHOTO_KEY || (isLocal() ? "local" : "");
  if (!secret) throw new Error("ID_PHOTO_KEY is not set.");
  return createHash("sha256").update(secret).digest();
}
/** "card" is the copy of an approved selfie that goes on the person's ID card. */
type Sealed = Picture | "card";
const label = (id: number, which: Sealed) => Buffer.from(`${id}:${which}`);

function seal(picture: Buffer, id: number, which: Sealed): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv).setAAD(label(id, which));
  const body = Buffer.concat([cipher.update(picture), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}
function unseal(sealed: Buffer, id: number, which: Sealed): Buffer {
  const cipher = createDecipheriv("aes-256-gcm", key(), sealed.subarray(0, 12)).setAAD(label(id, which)).setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([cipher.update(sealed.subarray(28)), cipher.final()]);
}

function requireJpeg(picture: Buffer) {
  if (picture.length > MAX_PICTURE) throw new UserError("That picture is too large. Try another one.");
  if (picture.length < 100 || picture.readUIntBE(0, 3) !== 0xffd8ff) throw new UserError("We couldn't read that picture. Try another one.");
}

async function dropOld(db: Db) {
  await db.query("delete from id_photos where sent_at < now() - make_interval(days => $1)", [KEEP_DAYS]);
  await db.query("update students s set approval = 'photos' where approval = 'waiting' and not exists (select 1 from id_photos p where p.student_id = s.id)");
}

export async function sendPictures(db: Db, id: number, idCard: Buffer, selfie: Buffer): Promise<void> {
  requireJpeg(idCard);
  requireJpeg(selfie);
  await db.tx(async (q) => {
    const [me] = await q.query("select 1 from students where id = $1 and approval = 'photos' for update", [id]);
    if (!me) throw new UserError("Your pictures were already sent.");
    await q.query("insert into id_photos (student_id, id_card, selfie) values ($1, $2, $3)", [id, seal(idCard, id, "id_card"), seal(selfie, id, "selfie")]);
    await q.query("update students set approval = 'waiting', review_note = null where id = $1", [id]);
  });
}

export interface Applicant { id: number; name: string; student_no: string; role: Role; school: string; sent: Date }

/** Who waits for this person's decision: teachers at a principal's school, or everyone for the super admin. */
export async function listWaiting(db: Db, reviewerId: number, schoolId: number | null): Promise<Applicant[]> {
  const as = await requireSupervisor(db, reviewerId, schoolId);
  await dropOld(db);
  return db.query<Applicant>(
    `select s.id, s.name, s.student_no, s.role, c.name as school, p.sent_at as sent
     from students s join id_photos p on p.student_id = s.id join schools c on c.id = s.school_id
     where s.approval = 'waiting' and ($1::int is null or s.school_id = $1) and (s.role = 'teacher' or $2)
     order by p.sent_at limit 50`,
    [schoolId, as === "admin"],
  );
}

/** Finds someone who is waiting, if this person may decide about them. */
async function applicant(q: Queryable, reviewerId: number, id: number) {
  const [who] = await q.query<{ name: string; role: Role; school_id: number; email: string | null; student_no: string }>(
    "select name, role, school_id, email, student_no from students where id = $1 and approval = 'waiting' for update", [id],
  );
  if (!who) throw new UserError("Someone already decided about this person.");
  const as = await requireSupervisor(q, reviewerId, who.school_id);
  if (who.role !== "teacher" && as !== "admin") throw new UserError("Only the super admin can decide about a principal.");
  return who;
}

export async function getPicture(db: Db, reviewerId: number, id: number, which: Picture): Promise<Buffer> {
  return db.tx(async (q) => {
    await applicant(q, reviewerId, id);
    const [row] = await q.query<{ picture: Uint8Array }>(`select ${which === "selfie" ? "selfie" : "id_card"} as picture from id_photos where student_id = $1`, [id]);
    if (!row) throw new UserError("Those pictures were deleted.");
    return unseal(Buffer.from(row.picture), id, which);
  });
}

export async function getCardPhoto(db: Db, id: number): Promise<Buffer | undefined> {
  const [row] = await db.query<{ photo: Uint8Array }>("select photo from card_photos where student_id = $1", [id]);
  return row && unseal(Buffer.from(row.photo), id, "card");
}

/**
 * Lets someone in, or asks them for new pictures. Either way the pictures are deleted,
 * except that an approved selfie moves to the person's ID card.
 */
export async function decide(db: Db, reviewerId: number, id: number, reason: string | null) {
  if (reason !== null && !REASONS.includes(reason)) throw new UserError("Choose a reason from the list.");
  return db.tx(async (q) => {
    const who = await applicant(q, reviewerId, id);
    const [sent] = await q.query<{ selfie: Uint8Array }>("delete from id_photos where student_id = $1 returning selfie", [id]);
    if (reason === null) {
      if (!sent) throw new UserError("Those pictures were deleted.");
      const photo = seal(unseal(Buffer.from(sent.selfie), id, "selfie"), id, "card");
      await q.query("insert into card_photos (student_id, photo) values ($1, $2) on conflict (student_id) do update set photo = excluded.photo", [id, photo]);
    }
    await q.query("update students set approval = $2, review_note = $3 where id = $1", [id, reason === null ? "approved" : "photos", reason]);
    return who;
  });
}
