import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSession, endSession, SESSION_DAYS, studentForToken, type Me } from "./accounts";
import { getDb } from "./db";
import { markSeen } from "./watching";

const COOKIE = "session";
/** Which school this browser used last, so that the front page can suggest it. */
const SCHOOL = "school";

export const currentStudent = cache(async (): Promise<Me | undefined> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return undefined;
  const db = await getDb();
  const me = await studentForToken(db, token);
  if (me?.stale) await markSeen(db, me.id);
  return me;
});

export async function requireStudent(): Promise<Me> {
  return (await currentStudent()) ?? redirect("/");
}

export async function lastSchool(): Promise<string | undefined> {
  return (await cookies()).get(SCHOOL)?.value;
}

export async function startSession(studentId: number, schoolSlug?: string): Promise<void> {
  const token = await createSession(await getDb(), studentId);
  const options = { httpOnly: true, sameSite: "lax", secure: !!process.env.VERCEL, path: "/" } as const;
  const jar = await cookies();
  jar.set(COOKIE, token, { ...options, maxAge: SESSION_DAYS * 86_400 });
  if (schoolSlug) jar.set(SCHOOL, schoolSlug, { ...options, maxAge: 365 * 86_400 });
}

export async function stopSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(await getDb(), token);
  jar.delete(COOKIE);
}
