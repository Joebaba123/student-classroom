import { expect, test } from "@playwright/test";

test("a teacher shares a code, sees the student, messages them, and removes them", async ({ page, browser }) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("/signup/teacher");
  await page.getByLabel("Made-up name").fill("Ms. Fern Sampleton");
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Get my ID" }).click();
  await expect(page.getByTestId("student-no")).toHaveText(/^TC-\w{6}$/);
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await page.getByLabel("New class name").fill("Fake Botany");
  await page.getByRole("button", { name: "Create class" }).click();
  await expect(page.getByText("Nobody has joined yet")).toBeVisible();
  const code = await page.getByTestId("class-code").innerText();

  const student = await (await browser.newContext()).newPage();
  await student.goto("/signup");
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
