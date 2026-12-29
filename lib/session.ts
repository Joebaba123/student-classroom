import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSession, endSession, SESSION_DAYS, studentForToken, type Me, type Role } from "./accounts";
import { CHALLENGE_MINUTES, isTrusted, TRUST_DAYS, trustDevice } from "./challenges";
import { getDb } from "./db";
import { SIDES, toSide } from "./roles";
import { markSeen } from "./watching";

// Each side has its own sign-in, so one browser can have a teacher in one tab and
// a student in another. The page's address says which side it is on.
const cookieOf = (side: Role) => `session_${side}`;
/** From before sides had their own. It still works for the side it belongs to. */
const OLD_COOKIE = "session";
/** Which school this browser used last, so that the front page can suggest it. */
const SCHOOL = "school";

/** proxy.ts sets this from the page's address, and scripts on a page send it themselves. */
const currentSide = async () => toSide((await headers()).get("x-side") ?? "");

/** Who is signed in on a side: the page's own, unless another is named. */
export const currentStudent = cache(async (named?: Role): Promise<Me | undefined> => {
  const side = named ?? (await currentSide());
  if (!side) return undefined;
  const jar = await cookies();
  const db = await getDb();
  for (const name of [cookieOf(side), OLD_COOKIE]) {
    const token = jar.get(name)?.value;
    const me = token ? await studentForToken(db, token) : undefined;
    if (me?.role !== side) continue;
    if (me.stale) await markSeen(db, me.id);
    return me;
  }
  return undefined;
});

/** A name for the internet connection being used. Vercel sets this itself, so a visitor can't fake it. */
export const connection = async () => (await headers()).get("x-real-ip") ?? "unknown";

/** Everyone signed in on this browser, at most one per side. */
export async function signedIn(): Promise<Me[]> {
  return (await Promise.all(SIDES.map((side) => currentStudent(side)))).filter((me) => me !== undefined);
}

/** Like currentStudent, but not for new staff who still wait for approval. */
export async function currentMember(named?: Role): Promise<Me | undefined> {
  const me = await currentStudent(named);
  return me?.approval === "approved" ? me : undefined;
}

/** The person signed in. `pending` is for the few pages that new staff may use before they're approved. */
export async function requireStudent({ pending = false } = {}): Promise<Me> {
  const me = (await currentStudent()) ?? redirect("/");
  if (me.approval !== "approved" && !pending) redirect(`/${me.role}/approval`);
  return me;
}

export async function lastSchool(): Promise<string | undefined> {
  return (await cookies()).get(SCHOOL)?.value;
}

export async function startSession(person: { id: number; role: Role }, schoolSlug?: string): Promise<void> {
  const token = await createSession(await getDb(), person.id);
  const options = PRIVATE();
  const jar = await cookies();
  jar.set(cookieOf(person.role), token, { ...options, maxAge: SESSION_DAYS * 86_400 });
  if (schoolSlug) jar.set(SCHOOL, schoolSlug, { ...options, maxAge: 365 * 86_400 });
}

// The step that waits for an emailed code, and the browsers that may skip it.
const CHALLENGE = "challenge";
const deviceOf = (side: Role) => `device_${side}`;
const PRIVATE = () => ({ httpOnly: true, sameSite: "lax", secure: !!process.env.VERCEL, path: "/" }) as const;

export const challengeToken = async () => (await cookies()).get(CHALLENGE)?.value ?? "";
export const keepChallenge = async (token: string) => void (await cookies()).set(CHALLENGE, token, { ...PRIVATE(), maxAge: CHALLENGE_MINUTES * 60 });
export const dropChallenge = async () => void (await cookies()).delete(CHALLENGE);

export async function trustThisDevice(person: { id: number; role: Role }): Promise<void> {
  (await cookies()).set(deviceOf(person.role), await trustDevice(await getDb(), person.id), { ...PRIVATE(), maxAge: TRUST_DAYS * 86_400 });
}
export async function deviceIsTrusted(person: { id: number; role: Role }): Promise<boolean> {
  const token = (await cookies()).get(deviceOf(person.role))?.value;
  return !!token && isTrusted(await getDb(), person.id, token);
}

/** Signs out one side and returns who it was. The others stay signed in. */
export async function stopSession(named?: Role): Promise<Me | undefined> {
  const side = named ?? (await currentSide());
  if (!side) return undefined;
  const jar = await cookies();
  const db = await getDb();
  let who: Me | undefined;
  for (const name of [cookieOf(side), OLD_COOKIE]) {
    const token = jar.get(name)?.value;
    const me = token ? await studentForToken(db, token) : undefined;
    if (!token || (name === OLD_COOKIE && me?.role !== side)) continue;
    await endSession(db, token);
    jar.delete(name);
    who ??= me;
  }
  return who;
}
