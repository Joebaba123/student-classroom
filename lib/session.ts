import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSession, endSession, SESSION_DAYS, studentForToken, type Student } from "./accounts";
import { getDb } from "./db";

const COOKIE = "session";

export const currentStudent = cache(async (): Promise<Student | undefined> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? studentForToken(await getDb(), token) : undefined;
});

export async function requireStudent(): Promise<Student> {
  return (await currentStudent()) ?? redirect("/student/signin");
}

export async function startSession(studentId: number): Promise<void> {
  const token = await createSession(await getDb(), studentId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: !!process.env.VERCEL,
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function stopSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(await getDb(), token);
  jar.delete(COOKIE);
}
