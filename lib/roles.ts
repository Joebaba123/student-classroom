import type { Role } from "./accounts";

/** The two entrances to the site: /student and /teacher. */
export function roleFromPath(who: string): Role | undefined {
  return who === "student" || who === "teacher" ? who : undefined;
}
