import type { Role } from "./accounts";

interface Entrance { noun: string; label: string; prefix: string; title: string; lead: string; example: string; code?: string }

/** What each kind of person sees at their entrance. `code` names the code they need to sign up. */
export const ENTRANCES: Record<Role, Entrance> = {
  student: {
    noun: "student",
    label: "For students",
    prefix: "SC",
    title: "Your classes, on one ID.",
    lead: "Get a student ID, join a class with the code from your teacher, and work with your group.",
    example: "Kiwi Sampleton",
  },
  teacher: {
    noun: "teacher",
    label: "For teachers",
    prefix: "TC",
    title: "Your class, on one code.",
    lead: "Create a class, share its code, and keep up with your students. To get an ID, you need the teacher code your principal made for you.",
    example: "Ms. Fern Sampleton",
    code: "Teacher code",
  },
  principal: {
    noun: "principal",
    label: "For the principal",
    prefix: "PR",
    title: "Your whole school, on one page.",
    lead: "Make codes for your teachers, and see every teacher, student and class in your school. To get an ID, you need your principal code.",
    example: "Principal Oak Sampleton",
    code: "Principal code",
  },
  admin: {
    noun: "super admin",
    label: "For the super admin",
    prefix: "AD",
    title: "Every school, on one page.",
    lead: "Add schools, see who is online and what is happening, and find out what is going wrong. You need the super admin code.",
    example: "Admin Sampleton",
    code: "Super admin code",
  },
};

export const SIDES = ["student", "teacher", "principal", "admin"] as const satisfies readonly Role[];

export const toSide = (s: string): Role | undefined => SIDES.find((side) => side === s);

/** The kinds of people who belong to a school, and so enter through its page. */
export function schoolRole(who: string): Exclude<Role, "admin"> | undefined {
  return who === "student" || who === "teacher" || who === "principal" ? who : undefined;
}

/** Where a role signs in. Everyone but the super admin starts from their school. */
export function entrancePath(role: Role, slug?: string | null): string {
  if (role === "admin") return "/admin";
  return slug && /^[a-z0-9-]+$/.test(slug) ? `/s/${slug}/${role}` : "/";
}
