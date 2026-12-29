import type { Role } from "./accounts";

export type Section = { id: string; label: string };

/** The sections of each dashboard. The menu offers these on pages without sections of their own. */
export const HOME: Record<Role, Section[]> = {
  student: [{ id: "classes", label: "My classes" }, { id: "join", label: "Join a class" }, { id: "id", label: "My ID" }],
  teacher: [{ id: "classes", label: "My classes" }, { id: "new-class", label: "New class" }, { id: "id", label: "My ID" }],
  principal: [
    { id: "teachers", label: "Teachers" }, { id: "approvals", label: "Approvals" }, { id: "students", label: "Students" }, { id: "classes", label: "Classes" },
    { id: "codes", label: "Codes" }, { id: "courses", label: "Courses" }, { id: "id", label: "My ID" },
  ],
  admin: [
    { id: "schools", label: "Schools" }, { id: "people", label: "People" }, { id: "problems", label: "Problems" }, { id: "approvals", label: "Approvals" },
    { id: "codes", label: "Codes" }, { id: "add-school", label: "Add school" }, { id: "activity", label: "Activity" },
  ],
};
