import { expect, test } from "@playwright/test";
import { getId, getTeacher, newPage, SAMPLE } from "./people";

test("a teacher shares a code, sees the student, messages them, and removes them", async ({ page, browser }) => {
  page.on("dialog", (d) => d.accept());
  await getTeacher(page, browser, "Ms. Fern Sampleton");
  await expect(page.getByTestId("student-no")).toHaveText(/^TC-\w{6}$/);
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await page.getByLabel("New class name").fill("Fake Botany");
  await page.getByRole("button", { name: "Create class" }).click();
  await expect(page.getByText("Nobody has joined yet")).toBeVisible();
  const code = await page.getByTestId("class-code").innerText();

  const student = await newPage(browser);
  await getId(student, `${SAMPLE}/student`, "Clover Mocksworth");
  await student.getByRole("link", { name: "Go to my dashboard" }).click();
  await student.getByLabel("Class code").fill(code);
  await student.getByRole("button", { name: "Join class" }).click();
  await expect(student.getByRole("button", { name: "Message teacher" })).toBeVisible();

  await page.reload();
  const row = page.getByRole("listitem", { name: "Clover Mocksworth", exact: true });
  await row.getByRole("button", { name: "Message" }).click();
  await page.getByLabel("Message", { exact: true }).fill("Welcome to class");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator(".mine")).toHaveText(/Welcome to class/);
  await student.getByRole("button", { name: "Message teacher" }).click();
  await expect(student.getByText("Welcome to class")).toBeVisible();

  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Fake Botany" }).click();
  await row.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: "Allow to rejoin" })).toBeVisible();
  await student.goto("/dashboard");
  await expect(student.getByText("No classes yet")).toBeVisible();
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

test("a teacher makes and deletes groups; opening the other side's link explains itself", async ({ page, browser }) => {
  page.on("dialog", (d) => d.accept());
  await getTeacher(page, browser, "Mr. Moss Placeholder");
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await page.getByLabel("New class name").fill("Fake Geology");
  await page.getByRole("button", { name: "Create class" }).click();
  const code = await page.getByTestId("class-code").innerText();

  const student = await newPage(browser);
  await getId(student, `${SAMPLE}/student`, "Pebble Testerly");
  await student.getByRole("link", { name: "Go to my dashboard" }).click();
  await student.getByLabel("Class code").fill(code);
  await student.getByRole("button", { name: "Join class" }).click();
  await student.getByLabel("New group name").fill("Team Bato");
  await student.getByRole("button", { name: "Create group" }).click();
  await student.getByRole("button", { name: "Group chat" }).click();
  await student.getByLabel("Message", { exact: true }).fill("Old message");
  await student.getByRole("button", { name: "Send" }).click();
  await expect(student.locator(".mine")).toBeVisible();

  await page.reload();
  const group = page.getByRole("listitem", { name: "Team Bato" });
  await expect(group).toContainText("1 of 5 places taken · 1 message");
  await page.getByLabel("New group name").fill("Project Group");
  await page.getByLabel("Most students").fill("3");
  await page.getByRole("button", { name: "Create group" }).click();
  const project = page.getByRole("listitem", { name: "Project Group" });
  await expect(project).toContainText("0 of 3 places taken");
  await page.getByLabel("Group for Pebble Testerly").selectOption("Project Group");
  await expect(project).toContainText("Pebble Testerly");
  await group.getByRole("button", { name: "Delete group" }).click();
  await expect(group).toHaveCount(0);
  await student.goto("/dashboard");
  await expect(student.getByText("Project Group")).toBeVisible();

  await student.goto(`${SAMPLE}/teacher`);
  await expect(student.getByText("You're signed in as a student")).toBeVisible();
  await student.getByRole("button", { name: /^Sign out and use/ }).click();
  await expect(student.getByRole("link", { name: "Get a teacher ID" })).toBeVisible();
});
