import { createHash } from "node:crypto";
import type { Db } from "./db";
import { UserError, WrongGuess } from "./errors";

/** A whole school can share one connection, so these are far above what one busy hour there needs. */
export const LIMITS = {
  password: { max: 100, minutes: 15, counts: "guesses" },
  "staff-code": { max: 20, minutes: 60, counts: "guesses" },
  "class-code": { max: 20, minutes: 60, counts: "guesses" },
  "id-photos": { max: 10, minutes: 60, counts: "successes" },
  reset: { max: 60, minutes: 60, counts: "successes" },
  mail: { max: 8, minutes: 60, counts: "successes" },
  "sign-up": { max: 300, minutes: 60, counts: "successes" },
} as const;

/**
 * Runs `fn` unless `who` (a connection or a person) did it too often. The try is
 * counted before it runs, so that many at the same moment can't slip through,
 * and taken back if it turns out not to count.
 */
export async function limited<T>(db: Db, what: keyof typeof LIMITS, who: string, fn: () => Promise<T>): Promise<T> {
  const { max, minutes, counts } = LIMITS[what];
  const key = `${what}:${createHash("sha256").update(who).digest("hex")}`;
  const [{ n }] = await db.query<{ n: number }>(
    `insert into limits (key, n, resets_at) values ($1, 1, now() + make_interval(mins => $2))
     on conflict (key) do update set
       n = case when limits.resets_at < now() then 1 else limits.n + 1 end,
       resets_at = case when limits.resets_at < now() then excluded.resets_at else limits.resets_at end
     returning n`,
    [key, minutes],
  );
  const takeBack = () => db.query("update limits set n = greatest(n - 1, 0) where key = $1", [key]);
  if (n > max) {
    await takeBack();
    throw new UserError(`Too many tries. For safety, wait up to ${minutes} minutes and try again.`);
  }
  if (Math.random() < 0.01) await db.query("delete from limits where resets_at < now()");
  let result: T;
  try {
    result = await fn();
  } catch (e) {
    if (counts !== "guesses" || !(e instanceof WrongGuess)) await takeBack();
    throw e;
  }
  if (counts !== "successes") await takeBack();
  return result;
}
