import type { Role } from "./accounts";

/** What each entrance to the site says: /student, /teacher and /principal. */
export const ENTRANCES: Record<Role, { label: string; prefix: string; title: string; lead: string; example: string }> = {
  student: {
    label: "For students",
    prefix: "SC",
    title: "Your classes, on one ID.",
    lead: "Get a student ID, join a class with the code from your teacher, and work with your group.",
    example: "Kiwi Sampleton",
  },
  teacher: {
    label: "For teachers",
    prefix: "TC",
    title: "Your class, on one code.",
    lead: "Create a class, share its code, and keep up with your students.",
    example: "Ms. Fern Sampleton",
  },
  principal: {
    label: "For the principal",
    prefix: "PR",
    title: "Your whole school, on one page.",
    lead: "See every teacher, student and class, and remove the ones that don't belong. You need the principal code.",
    example: "Principal Oak Sampleton",
  },
};

export function roleFromPath(who: string): Role | undefined {
  return Object.hasOwn(ENTRANCES, who) ? (who as Role) : undefined;
}
