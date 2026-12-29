import { expect, test } from "@playwright/test";
import { adminAt, fillStudent, getId, makeCode, newPage, shown, signUp, section, signOut, confirmEmail, sendPictures, approve } from "./people";

test("a new school: admin adds it, principal invites a teacher, a student finds it", async ({ page: admin, browser }, info) => {
  const name = `Fake Narra School ${info.project.name}`;
  const path = `/s/fake-narra-school-${info.project.name}`;
  await signUp(admin, "/admin", "Admin Sampleton", "let-me-in-please");
  await expect(admin.getByText("That isn't the super admin code")).toBeVisible();
  await getId(admin, "/admin", "Admin Sampleton", "LOCAL-SUPER-ADMIN");
  await admin.goto("/admin/dashboard");
  await section(admin, "Add school");
  await admin.getByLabel("New school's name").fill(name);
  await admin.getByRole("button", { name: "Add school" }).click();
  await admin.getByRole("list", { name: "Schools" }).getByRole("listitem", { name }).getByRole("link", { name: "Open" }).click();
  await expect(admin).toHaveURL(/school=\d+/); // The list of schools has a Codes section too.
  await section(admin, "Codes");
  const principalCode = await admin.getByRole("list", { name: "Unused principal codes" }).locator(".code").innerText();

  const principal = await newPage(browser);
  principal.on("dialog", (d) => d.accept());
  expect(await getId(principal, `${path}/principal`, `Principal Oak ${info.project.name}`, principalCode)).toMatch(/^PR-/);
  await sendPictures(principal);
  await approve(admin, "admin", `Principal Oak ${info.project.name}`);
  await principal.goto("/principal/dashboard");
  await expect(principal.getByText("General Mathematics")).toHaveCount(0); // Another school's class.
  const teacherCode = await makeCode(principal, "teacher");

  await section(principal, "Courses");
  await principal.getByLabel("GAS").check();
  await principal.getByRole("button", { name: "Save courses" }).click();
  await expect(principal.getByText("Courses and strands (1)")).toBeVisible();

  const teacher = await newPage(browser);
  await getId(teacher, `${path}/teacher`, `Mr. Bogus ${info.project.name}`, teacherCode);
  await sendPictures(teacher);
  await approve(principal, "principal", `Mr. Bogus ${info.project.name}`);
  await signUp(await newPage(browser), `${path}/teacher`, "Copycat", teacherCode);

  const student = await newPage(browser);
  await student.goto("/schools");
  await student.getByLabel("School name").fill("narra school " + info.project.name);
  await expect(student.getByRole("list", { name: "Schools" }).getByRole("listitem")).toHaveCount(1);
  await student.goto("/");
  await student.getByRole("link", { name: "Senior High School" }).click();
  await student.getByRole("link", { name: "GAS" }).click();
  await expect(student.getByRole("link", { name: "Tala Sample Science High School" })).toHaveCount(0); // It has only STEM.
  await student.getByRole("link", { name }).click();
  await student.getByRole("link", { name: "I'm a student" }).click();
  await student.getByRole("link", { name: "Get a student ID" }).click();
  await expect(student.getByLabel("Course or strand")).toHaveValue("gas"); // Chosen on the way here.
  await fillStudent(student, "Kiwi Sampleton");
  await student.getByLabel("Password").fill("made-up-pass");
  await student.getByRole("button", { name: "Get my ID" }).click();
  await confirmEmail(student);
  await student.getByRole("link", { name: "Go to my dashboard" }).click();
  await section(student, "Join a class");
  await student.getByLabel("Class code").fill("MATH-7K2");
  await student.getByRole("button", { name: "Join class" }).click();
  await expect(student.getByText("No class at your school uses that code")).toBeVisible();

  await principal.reload();
  await section(principal, "Students");
  await expect(principal.getByRole("listitem", { name: "Sampleton, Kiwi" })).toBeVisible();
  await expect(principal.getByRole("listitem", { name: "Copycat" })).toHaveCount(0);
  await principal.goto("/principal/dashboard?school=1"); // Ignored: a principal only has their own school.
  await expect(principal.getByText("General Mathematics")).toHaveCount(0);
  await section(principal, "Teachers");
  await principal.getByRole("button", { name: "Delete teacher" }).click();
  await expect(principal.getByRole("listitem", { name: `Mr. Bogus ${info.project.name}` })).toHaveCount(0);
  await teacher.goto("/teacher/dashboard");
  await expect(teacher.getByRole("heading", { name: "Find your school" })).toBeVisible();
});

test("the super admin makes codes beside each school", async ({ page: admin, browser }, info) => {
  await getId(admin, "/admin", "Admin Sampleton", "LOCAL-SUPER-ADMIN");
  await admin.goto("/admin/dashboard");
  await section(admin, "Codes");
  await admin.getByLabel("Search people or schools").fill("narra sample");
  await admin.getByRole("button", { name: "Search" }).click();
  const list = admin.getByRole("list", { name: "Codes by school" });
  await expect(list.locator("> li")).toHaveCount(1);
  await admin.goto("/admin/dashboard?view=codes");
  const row = (school: string) => list.getByRole("listitem", { name: school, exact: true });
  for (const role of ["teacher", "principal"]) {
    await row("Narra Sample Academy").getByRole("button", { name: `Make a ${role} code for Narra Sample Academy` }).click();
    await expect(row("Narra Sample Academy")).toContainText(`New ${role} code for Narra Sample Academy`);
    const code = await row("Narra Sample Academy").getByTestId("new-code").innerText();
    await expect(row("Sample High School").getByTestId("new-code")).toHaveCount(0);
    if (process.env.SHOTS) await admin.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-codes.png` });
    await getId(await newPage(browser), `/s/narra-sample-academy/${role}`, `Fake ${role} ${info.project.name}`, code);
  }
});

test("the super admin sees who is online, what happens, and what breaks", async ({ page: admin, browser }, info) => {
  const typed = `Papaya ${info.project.name}`;
  const name = shown(typed);
  await adminAt(admin, "Sample High School");
  const student = await newPage(browser);
  await getId(student, "/s/sample-high-school/student", typed);
  await student.goto("/student/dashboard");
  await student.evaluate((n) => { setTimeout(() => { throw new Error(`Made-up failure ${n}`); }, 0); }, info.project.name);

  await admin.goto("/admin/dashboard?q=" + encodeURIComponent(name));
  const row = admin.getByRole("list", { name: "People" }).getByRole("listitem", { name });
  await section(admin, "People");
  await expect(row).toContainText("Online");
  await section(admin, "Activity");
  await expect(admin.getByRole("list", { name: "Activity" }).getByText(name)).toHaveCount(2); // Got an ID, and confirmed an email.
  const problem = admin.getByRole("list", { name: "Problems" }).getByRole("listitem").filter({ hasText: `Made-up failure ${info.project.name}` });
  // These arrive on their own: the page refreshes itself.
  await section(admin, "Problems");
  await expect(problem).toContainText(`Last person: ${name}`, { timeout: 15_000 });
  await signOut(student);
  await section(admin, "People");
  await expect(row).toContainText("Offline", { timeout: 15_000 });
  await section(admin, "Problems");
  await problem.getByRole("button", { name: "Mark as fixed" }).click();
  await expect(problem).toHaveCount(0);
  await admin.goto("/");
  await expect(admin.getByRole("listitem", { name: "Admin Sampleton" })).toBeVisible();
});

test("a stuck Alt key opens pages instead of saving them", async ({ page }) => {
  let saved = 0;
  page.on("download", () => saved++);
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Junior High School" }).click({ modifiers: ["Alt"] });
  await expect(page.getByRole("heading", { name: "Which school is yours?" })).toBeVisible();
  await page.getByRole("link", { name: /See all schools/ }).click({ modifiers: ["Alt"] });
  await expect(page.getByRole("heading", { name: "All schools" })).toBeVisible();
  expect(saved).toBe(0);
});
