import { expect, test } from "@playwright/test";

test("a teacher shares a code, sees the student, messages them, and removes them", async ({ page, browser }) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("/teacher/signup");
  const signUp = async (code: string) => {
    await page.getByLabel("Made-up name").fill("Ms. Fern Sampleton");
    await page.getByLabel("School teacher code").fill(code);
    await page.getByLabel("Password").fill("made-up-pass");
    await page.getByRole("button", { name: "Get my ID" }).click();
  };
  await signUp("just-for-fun-123");
  await expect(page.getByText("isn't the school's teacher code")).toBeVisible();
  await signUp("local teacher");
  await expect(page.getByTestId("student-no")).toHaveText(/^TC-\w{6}$/);
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await page.getByLabel("New class name").fill("Fake Botany");
  await page.getByRole("button", { name: "Create class" }).click();
  await expect(page.getByText("Nobody has joined yet")).toBeVisible();
  const code = await page.getByTestId("class-code").innerText();

  const student = await (await browser.newContext()).newPage();
  await student.goto("/student/signup");
  await student.getByLabel("Made-up name").fill("Clover Mocksworth");
  await student.getByLabel("Password").fill("made-up-pass");
  await student.getByRole("button", { name: "Get my ID" }).click();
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

test("the student and teacher links stay separate", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/student$/);
  for (const path of ["/student", "/student/signup", "/student/signin"]) {
    await page.goto(path);
    await expect(page.locator('a[href^="/teacher"]')).toHaveCount(0);
  }
  await page.getByLabel("Student ID").fill("TC-AAAA22");
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That's a teacher ID")).toBeVisible();
  await page.goto("/principal");
  await expect(page.getByText("We can't find that page")).toBeVisible();
});

test("a teacher makes and deletes groups; opening the other side's link explains itself", async ({ page, browser }) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("/teacher/signup");
  await page.getByLabel("Made-up name").fill("Mr. Moss Placeholder");
  await page.getByLabel("School teacher code").fill("LOCAL-TEACHER");
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Get my ID" }).click();
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await page.getByLabel("New class name").fill("Fake Geology");
  await page.getByRole("button", { name: "Create class" }).click();
  const code = await page.getByTestId("class-code").innerText();

  const student = await (await browser.newContext()).newPage();
  await student.goto("/student/signup");
  await student.getByLabel("Made-up name").fill("Pebble Testerly");
  await student.getByLabel("Password").fill("made-up-pass");
  await student.getByRole("button", { name: "Get my ID" }).click();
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

  await student.goto("/teacher");
  await expect(student.getByText("You're signed in as a student")).toBeVisible();
  await student.getByRole("button", { name: "Sign out and continue" }).click();
  await expect(student.getByRole("link", { name: "Get a teacher ID" })).toBeVisible();
});
