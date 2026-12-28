import { expect, test } from "@playwright/test";

test("the principal finds a fake teacher and deletes them", async ({ page, browser }, info) => {
  page.on("dialog", (d) => d.accept());
  const fake = `Mr. Bogus ${info.project.name}`;
  const teacher = await (await browser.newContext()).newPage();
  await teacher.goto("/teacher/signup");
  await teacher.getByLabel("Made-up name").fill(fake);
  await teacher.getByLabel("Password").fill("made-up-pass");
  await teacher.getByRole("button", { name: "Get my ID" }).click();
  await teacher.getByRole("link", { name: "Go to my dashboard" }).click();
  await teacher.getByLabel("New class name").fill("Bogus Class");
  await teacher.getByRole("button", { name: "Create class" }).click();
  await expect(teacher.getByTestId("class-code")).toBeVisible();

  const signUp = async (code: string) => {
    await page.goto("/principal/signup");
    await page.getByLabel("Made-up name").fill("Principal Oak Sampleton");
    await page.getByLabel("Principal code").fill(code);
    await page.getByLabel("Password").fill("made-up-pass");
    await page.getByRole("button", { name: "Get my ID" }).click();
  };
  await signUp("let-me-in-please");
  await expect(page.getByText("That isn't the principal code")).toBeVisible();
  await signUp("LOCAL-PRINCIPAL");
  await expect(page.getByTestId("student-no")).toHaveText(/^PR-\w{6}$/);
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await expect(page.getByRole("listitem", { name: "General Mathematics" })).toBeVisible();

  await page.getByLabel("Search names, IDs or codes").fill(fake);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("listitem", { name: "General Mathematics" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete teacher" }).click();
  await expect(page.getByRole("listitem", { name: fake })).toHaveCount(0);
  await teacher.goto("/dashboard");
  await expect(teacher).toHaveURL(/signin/);
});
