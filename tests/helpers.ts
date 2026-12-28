import * as accounts from "../lib/accounts";
import type { Role } from "../lib/accounts";
import { migrate, openEmbedded, openPostgres, type Db } from "../lib/db";
import { seed } from "../lib/seed";

/** A fresh, seeded database: embedded by default, or the server in TEST_DATABASE_URL. */
export async function testDb(): Promise<Db> {
  const url = process.env.TEST_DATABASE_URL;
  let db: Db;
  if (url) {
    if (!new URL(url).pathname.endsWith("_test"))
      throw new Error("TEST_DATABASE_URL must name a database ending in _test, because tests erase it.");
    db = openPostgres(url);
    await db.exec("drop schema public cascade; create schema public;");
  } else {
    db = await openEmbedded();
  }
  await migrate(db);
  await seed(db);
  return db;
}

/** The school that the first migration of schools creates, where the made-up classes are. */
export const SAMPLE = 1;

export const register = (db: Db, name: string, password: string, role: Role = "student", school: number | null = SAMPLE) =>
  accounts.register(db, name, password, role, role === "admin" ? null : school);
export const signIn = (db: Db, no: string, password: string, role: Role = "student", school: number | null = SAMPLE) =>
  accounts.signIn(db, no, password, role, role === "admin" ? null : school);
