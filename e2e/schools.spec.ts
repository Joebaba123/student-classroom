import { expect, test } from "@playwright/test";
import { adminAt, getId, makeCode, newPage, signUp } from "./people";

test("a new school: admin adds it, principal invites a teacher, a student finds it", async ({ page: admin, browser }, info) => {
  const name = `Fake Narra School ${info.project.name}`;
  const path = `/s/fake-narra-school-${info.project.name}`;
  await signUp(admin, "/admin", "Admin Sampleton", "let-me-in-please");
  await expect(admin.getByText("That isn't the super admin code")).toBeVisible();
  await getId(admin, "/admin", "Admin Sampleton", "LOCAL-SUPER-ADMIN");
  await admin.goto("/admin/dashboard");
  await admin.getByLabel("New school's name").fill(name);
  await admin.getByRole("button", { name: "Add school" }).click();
  await admin.getByRole("list", { name: "Schools" }).getByRole("listitem", { name }).getByRole("link", { name: "Open" }).click();
  const principalCode = await admin.getByRole("list", { name: "Unused principal codes" }).locator(".code").innerText();

  const principal = await newPage(browser);
  principal.on("dialog", (d) => d.accept());
  expect(await getId(principal, `${path}/principal`, "Principal Oak Sampleton", principalCode)).toMatch(/^PR-/);
  await principal.goto("/principal/dashboard");
  await expect(principal.getByText("General Mathematics")).toHaveCount(0); // Another school's class.
  const teacherCode = await makeCode(principal, "teacher", "Mr. Bogus");

  const teacher = await newPage(browser);
  await getId(teacher, `${path}/teacher`, "Mr. Bogus", teacherCode);
  await signUp(await newPage(browser), `${path}/teacher`, "Copycat", teacherCode);

  const student = await newPage(browser);
  await student.goto("/");
  await student.getByLabel("School name").fill("narra school " + info.project.name);
  await expect(student.getByRole("list", { name: "Schools" }).getByRole("listitem")).toHaveCount(1);
  await student.getByRole("link", { name }).click();
  await student.getByRole("link", { name: "I'm a student" }).click();
  await student.getByRole("link", { name: "Get a student ID" }).click();
  await student.getByLabel("Made-up name").fill("Kiwi Sampleton");
  await student.getByLabel("Password").fill("made-up-pass");
  await student.getByRole("button", { name: "Get my ID" }).click();
  await student.getByRole("link", { name: "Go to my dashboard" }).click();
  await student.getByLabel("Class code").fill("MATH-7K2");
  await student.getByRole("button", { name: "Join class" }).click();
  await expect(student.getByText("No class at your school uses that code")).toBeVisible();

  await principal.reload();
  await expect(principal.getByRole("listitem", { name: "Kiwi Sampleton" })).toBeVisible();
  await expect(principal.getByRole("listitem", { name: "Copycat" })).toHaveCount(0);
  await principal.goto("/principal/dashboard?school=1"); // Ignored: a principal only has their own school.
  await expect(principal.getByText("General Mathematics")).toHaveCount(0);
  await principal.getByRole("button", { name: "Delete teacher" }).click();
  await expect(principal.getByRole("listitem", { name: "Mr. Bogus" })).toHaveCount(0);
  await teacher.goto("/teacher/dashboard");
  await expect(teacher.getByRole("heading", { name: "Find your school" })).toBeVisible();
});

test("the super admin sees who is online, what happens, and what breaks", async ({ page: admin, browser }, info) => {
  const name = `Papaya ${info.project.name}`;
  await adminAt(admin, "Sample High School");
  const student = await newPage(browser);
  await getId(student, "/s/sample-high-school/student", name);
  await student.goto("/student/dashboard");
  await student.evaluate((n) => { setTimeout(() => { throw new Error(`Made-up failure ${n}`); }, 0); }, info.project.name);

  await admin.goto("/admin/dashboard?q=" + encodeURIComponent(name));
  const row = admin.getByRole("list", { name: "People" }).getByRole("listitem", { name });
  await expect(row).toContainText("Online");
  await expect(admin.getByRole("list", { name: "Activity" }).getByText(name)).toHaveCount(1);
  const problem = admin.getByRole("list", { name: "Problems" }).getByRole("listitem").filter({ hasText: `Made-up failure ${info.project.name}` });
  // These arrive on their own: the page refreshes itself.
  await expect(problem).toContainText(`Last person: ${name}`, { timeout: 15_000 });
  await student.getByRole("button", { name: "Sign out" }).click();
  await expect(row).toContainText("Offline", { timeout: 15_000 });
  await problem.getByRole("button", { name: "Mark as fixed" }).click();
  await expect(problem).toHaveCount(0);
  await admin.goto("/");
  await expect(admin.getByRole("listitem", { name: "Admin Sampleton" })).toBeVisible();
});
