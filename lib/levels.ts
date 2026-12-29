// Used by pages in the browser too, so nothing here may touch the database.
export type Level = "college" | "shs" | "jhs";

export const LEVELS: Record<Level, { label: string; about: string; pick: string; thing: string; years: string[] }> = {
  college: {
    label: "College", about: "Choose your course, then your school.", pick: "Which course are you taking?", thing: "course",
    years: ["1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year"],
  },
  shs: {
    label: "Senior High School", about: "Grades 11 and 12. Choose your strand, then your school.", pick: "Which strand are you in?", thing: "strand",
    years: ["Grade 11", "Grade 12"],
  },
  jhs: {
    label: "Junior High School", about: "Grades 7 to 10. Go straight to the schools.", pick: "Which school is yours?", thing: "grade",
    years: ["Grade 7", "Grade 8", "Grade 9", "Grade 10"],
  },
};
export const LEVEL_ORDER = ["college", "shs", "jhs"] as const satisfies readonly Level[];
export const toLevel = (s: string): Level | undefined => LEVEL_ORDER.find((l) => l === s);

export const SUFFIXES = ["Jr.", "Sr.", "II", "III", "IV", "V"];

export interface Program { id: number; level: Level; slug: string; short: string; name: string; field: string }

/** "Grade 11 STEM", "2nd Year BS Nursing" or "Grade 8". Empty when nothing is known. */
export function studies(p: { year_level: string | null; program: string | null; level: Level | null }): string {
  return [p.year_level, p.level === "jhs" ? null : p.program].filter(Boolean).join(" ");
}

/** The first message a student sends to a teacher or principal. They can change it before sending. */
export function introduction(me: { name: string; school: string | null; studies: string }, to: string): string {
  return [
    `Good day, ${to}.`,
    `I am ${me.name}, a ${me.studies ? `${me.studies} student` : "student"}${me.school ? ` at ${me.school}` : ""}. ` +
      "I would like to introduce myself, and I hope I may message you here when I have a question.",
    "Thank you.",
  ].join("\n\n");
}
