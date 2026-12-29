import { expect, test } from "@playwright/test";
import { adminAt, getId, getTeacher, makeCode, newPage, SAMPLE, section, signOut, sendPictures, approve } from "./people";

test("a teacher shares a code, sees the student, messages them, and removes them", async ({ page, browser }, info) => {
  page.on("dialog", (d) => d.accept());
  await getTeacher(page, browser, `Ms. Fern ${info.project.name}`);
  await expect(page.getByTestId("student-no")).toHaveText(/^TC-\w{6}$/);
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await section(page, "New class");
  await page.getByLabel("New class name").fill("Fake Botany");
  await page.getByRole("button", { name: "Create class" }).click();
  await expect(page.getByText("Nobody has joined yet")).toBeVisible();
  const code = await page.getByTestId("class-code").innerText();

  const student = await newPage(browser);
  await getId(student, `${SAMPLE}/student`, "Clover Mocksworth");
  await student.getByRole("link", { name: "Go to my dashboard" }).click();
  await section(student, "Join a class");
  await student.getByLabel("Class code").fill(code);
  await student.getByRole("button", { name: "Join class" }).click();
  await expect(student.getByRole("button", { name: "Message teacher" })).toBeVisible();

  await page.reload();
  const row = page.getByRole("listitem", { name: "Mocksworth, Clover", exact: true });
  await row.getByRole("button", { name: "Message" }).click();
  await page.getByLabel("Message", { exact: true }).fill("Welcome to class");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator(".mine")).toHaveText(/Welcome to class/);
  await student.getByRole("button", { name: "Message teacher" }).click();
  await expect(student.locator(".msg").getByText("Welcome to class")).toBeVisible();

  await page.goto("/teacher/dashboard");
  await page.getByRole("link", { name: "Fake Botany" }).click();
  await row.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: "Allow to rejoin" })).toBeVisible();
  await student.goto("/student/dashboard");
  await expect(student.getByText("No classes yet")).toBeVisible();
  await section(student, "Join a class");
  await student.getByLabel("Class code").fill(code);
  await student.getByRole("button", { name: "Join class" }).click();
  await expect(student.getByText("Your teacher removed you")).toBeVisible();
});

test("choosing teacher doesn't get a student in, and old links lead to the schools", async ({ page }) => {
  for (const old of ["/student", "/teacher/signup", "/principal"]) {
    await page.goto(old);
    await expect(page.getByRole("heading", { name: "Find your school" })).toBeVisible();
  }
  await page.goto(SAMPLE);
  await page.getByRole("link", { name: "I'm a teacher" }).click();
  await page.getByRole("link", { name: "Get a teacher ID" }).click();
  await page.getByLabel("Made-up name").fill("Sneaky Fictional");
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Get my ID" }).click();
  await expect(page).toHaveURL(/teacher\/signup/); // The code is required.
  await page.getByLabel("Teacher code").fill("AAAA-BBBB");
  await page.getByRole("button", { name: "Get my ID" }).click();
  await expect(page.getByText("That code doesn't work")).toBeVisible();
  await page.goto(`${SAMPLE}/student/signin`);
  await page.getByLabel("Student ID").fill("TC-AAAA22");
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That isn't a student ID")).toBeVisible();
  for (const missing of [`${SAMPLE}/janitor`, `${SAMPLE}/admin`, "/s/no-such-school", "/s/no-such-school/student"]) {
    await page.goto(missing);
    await expect(page.getByText("We can't find that page")).toBeVisible();
  }
});

test("a class page shows one section at a time, and keeps it", async ({ page, browser }, info) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await getTeacher(page, browser, `Ms. Reed ${info.project.name}`);
  await page.goto("/teacher/dashboard");
  await section(page, "New class");
  await page.getByLabel("New class name").fill("Fake Sections");
  await page.getByRole("button", { name: "Create class" }).click();
  const students = page.getByRole("heading", { name: "Students (0)" });
  await expect(students).toBeVisible();
  await expect(page.getByLabel("New group name")).toBeHidden();
  await section(page, "New group");
  await expect(students).toBeHidden();
  await page.getByLabel("New group name").fill("Team Reed");
  await page.getByRole("button", { name: "Create group" }).click();
  // Goes to the list it was added to.
  await expect(page.getByRole("listitem", { name: "Team Reed" })).toBeVisible();
  await page.getByRole("button", { name: "View chat" }).click();
  await expect(page).toHaveURL(/messages/);
  await page.goBack();
  await expect(page.getByRole("listitem", { name: "Team Reed" })).toBeVisible();
  await expect(students).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // The messages page has no sections, so its menu leads to the dashboard's.
  await page.goto("/teacher/messages");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("link", { name: "My ID" }).click();
  await expect(page.locator(".idcard")).toBeVisible();
  await page.goto("/teacher/dashboard");
  await page.getByRole("link", { name: "Fake Sections" }).click();
  // A wide screen has the sections in the sidebar instead of a menu.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("button", { name: "Menu" })).toBeHidden();
  await section(page, "Groups");
  await expect(students).toBeHidden();
  await section(page, "Students");
  await expect(students).toBeVisible();
});

test("a teacher makes and deletes groups", async ({ page, browser }, info) => {
  page.on("dialog", (d) => d.accept());
  await getTeacher(page, browser, `Mr. Moss ${info.project.name}`);
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await section(page, "New class");
  await page.getByLabel("New class name").fill("Fake Geology");
  await page.getByRole("button", { name: "Create class" }).click();
  const code = await page.getByTestId("class-code").innerText();

  const student = await newPage(browser);
  await getId(student, `${SAMPLE}/student`, "Pebble Testerly");
  await student.getByRole("link", { name: "Go to my dashboard" }).click();
  await section(student, "Join a class");
  await student.getByLabel("Class code").fill(code);
  await student.getByRole("button", { name: "Join class" }).click();
  await section(student, "New group");
  await student.getByLabel("New group name").fill("Team Bato");
  await student.getByRole("button", { name: "Create group" }).click();
  await student.getByRole("button", { name: "Group chat" }).click();
  await student.getByLabel("Message", { exact: true }).fill("Old message");
  await student.getByRole("button", { name: "Send" }).click();
  await expect(student.locator(".mine")).toBeVisible();

  await page.reload();
  const group = page.getByRole("listitem", { name: "Team Bato" });
  await section(page, "Groups");
  await expect(group).toContainText("1 of 5 places taken · 1 message");
  await section(page, "New group");
  await page.getByLabel("New group name").fill("Project Group");
  await page.getByLabel("Most students").fill("3");
  await page.getByRole("button", { name: "Create group" }).click();
  const project = page.getByRole("listitem", { name: "Project Group" });
  await expect(project).toContainText("0 of 3 places taken");
  await section(page, "Students");
  await page.getByLabel("Group for Testerly, Pebble").selectOption("Project Group");
  await section(page, "Groups");
  await expect(project).toContainText("Testerly, Pebble");
  await section(page, "Groups");
  await group.getByRole("button", { name: "Delete group" }).click();
  await expect(group).toHaveCount(0);
  await student.goto("/student/dashboard");
  await expect(student.getByText("Project Group")).toBeVisible();
});

test("one browser holds a super admin, a principal, a teacher and a student in separate tabs", async ({ page: admin, context }, info) => {
  await adminAt(admin, "Sample High School");
  const code = await makeCode(admin, "teacher");
  const teacher = await context.newPage();
  await teacher.goto(`${SAMPLE}/teacher`);
  await expect(teacher.getByRole("link", { name: "Get a teacher ID" })).toBeVisible();
  await getId(teacher, `${SAMPLE}/teacher`, `Ms. Tab ${info.project.name}`, code);
  await sendPictures(teacher);
  await approve(admin, "admin", `Ms. Tab ${info.project.name}`);
  await teacher.goto("/teacher/welcome");
  await teacher.getByRole("link", { name: "Go to my dashboard" }).click();
  await section(teacher, "New class");
  await teacher.getByLabel("New class name").fill("Fake Tabs");
  await teacher.getByRole("button", { name: "Create class" }).click();
  const student = await context.newPage();
  await getId(student, `${SAMPLE}/student`, "Tabby Mocksworth");
  await student.getByRole("link", { name: "Go to my dashboard" }).click();
  await section(student, "Join a class");
  await student.getByLabel("Class code").fill(await teacher.getByTestId("class-code").innerText());
  await student.getByRole("button", { name: "Join class" }).click();
  await student.getByRole("button", { name: "Message teacher" }).click();
  await student.getByLabel("Message", { exact: true }).fill("From my own tab");
  await student.getByRole("button", { name: "Send" }).click();
  await expect(student.locator(".mine")).toBeVisible();

  // Reloading shows each tab is still its own person.
  await teacher.reload();
  await expect(teacher.getByRole("listitem", { name: "Mocksworth, Tabby" })).toBeVisible();
  await teacher.getByRole("link", { name: /^Messages/ }).click();
  await teacher.getByRole("link", { name: /Mocksworth, Tabby/ }).click();
  await expect(teacher.locator(".msg:not(.mine)")).toContainText("From my own tab");
  await admin.reload();
  await expect(admin.getByRole("heading", { name: "Sample High School" })).toBeVisible();

  // A principal too, without signing out of the super admin.
  const principalCode = await makeCode(admin, "principal");
  const principal = await context.newPage();
  await getId(principal, `${SAMPLE}/principal`, `Principal Tab ${info.project.name}`, principalCode);
  await sendPictures(principal);
  await approve(admin, "admin", `Principal Tab ${info.project.name}`);
  await principal.goto("/principal/welcome");
  await principal.getByRole("link", { name: "Go to my dashboard" }).click();
  await expect(principal.getByRole("heading", { name: "Whole school" })).toBeVisible();
  await admin.reload();
  await section(admin, "Codes");
  await expect(admin.getByRole("button", { name: "Make a principal code" })).toBeVisible();

  // An entrance goes straight in, and signing out of one side leaves the others.
  await student.goto("/admin");
  await expect(student).toHaveURL(/admin\/dashboard/);
  await student.goto("/");
  await expect(student.getByRole("list", { name: "Signed in on this browser" }).getByRole("listitem")).toHaveCount(4);
  await signOut(teacher);
  await expect(teacher.getByRole("link", { name: "Get a teacher ID" })).toBeVisible();
  await student.goto("/student/dashboard");
  await expect(student.getByRole("link", { name: "Fake Tabs" })).toBeVisible();
  // Being signed in as a student opens nothing on another side.
  await student.goto("/teacher/dashboard");
  await expect(student.getByRole("heading", { name: "Find your school" })).toBeVisible();
});
