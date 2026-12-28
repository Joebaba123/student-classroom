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
