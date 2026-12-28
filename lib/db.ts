import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs a script of several statements, without parameters. */
  exec(sql: string): Promise<void>;
}

export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function openPostgres(url: string): Db {
  const ca = process.env.DATABASE_CA_CERT;
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    connectionTimeoutMillis: 10_000,
    ...(ca ? { ssl: { ca } } : {}),
  });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (e) => console.error("Idle database connection failed:", e.message));

  const wrap = (c: pg.Pool | pg.PoolClient): Queryable => ({
    query: async <T>(sql: string, params: unknown[] = []) => (await c.query(sql, params)).rows as T[],
    exec: async (sql) => void (await c.query(sql)),
  });
  return {
    ...wrap(pool),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await fn(wrap(client));
        await client.query("commit");
        return result;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** Postgres running inside Node, for local development and tests. */
export async function openEmbedded(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const lite = await PGlite.create(dir);
  type Runner = Pick<typeof lite, "query" | "exec">;
  const wrap = (c: Runner): Queryable => ({
    query: async <T>(sql: string, params: unknown[] = []) => (await c.query<T>(sql, params)).rows,
    exec: async (sql) => void (await c.exec(sql)),
  });
  return {
    ...wrap(lite),
    tx: (fn) => lite.transaction((t) => fn(wrap(t))),
    close: () => lite.close(),
  };
}

export async function migrate(db: Db, dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "db", "migrations")): Promise<string[]> {
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now()); alter table schema_migrations enable row level security;",
  );
  const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  const pending = (await readdir(/*turbopackIgnore: true*/ dir)).filter((f) => f.endsWith(".sql") && !done.has(f)).sort();
  for (const name of pending) {
    const sql = await readFile(path.join(/*turbopackIgnore: true*/ dir, name), "utf8");
    await db.tx(async (q) => {
      await q.exec(sql);
      await q.query("insert into schema_migrations (name) values ($1)", [name]);
    });
  }
  return pending;
}

// Kept on globalThis so that hot reload reuses the open database.
const cache = globalThis as unknown as { __db?: Promise<Db> };

export function getDb(): Promise<Db> {
  cache.__db ??= open().catch((e) => {
    cache.__db = undefined;
    throw e;
  });
  return cache.__db;
}

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return openPostgres(url);
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set for this deployment.");
  const dir = process.env.LOCAL_DB_DIR ?? ".data";
  const db = await openEmbedded(dir);
  await migrate(db);
  const { seed } = await import("./seed");
  await seed(db);
  return db;
}
