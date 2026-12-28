import { expect, type Browser, type Page } from "@playwright/test";

export const SAMPLE = "/s/sample-high-school";
export const newPage = async (browser: Browser) => (await browser.newContext()).newPage();

/** Fills in the sign-up form at an entrance such as "/admin" or "/s/some-school/teacher". */
export async function signUp(page: Page, entrance: string, name: string, code?: string) {
  await page.goto(`${entrance}/signup`);
  await page.getByLabel("Made-up name").fill(name);
  if (code !== undefined) await page.getByLabel(/code$/).fill(code);
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Get my ID" }).click();
}

export async function getId(page: Page, entrance: string, name: string, code?: string): Promise<string> {
  await signUp(page, entrance, name, code);
  await expect(page).toHaveURL(/welcome/);
  return page.getByTestId("student-no").innerText();
}

/** Opens a school as a new super admin. */
export async function adminAt(page: Page, school: string) {
  await getId(page, "/admin", "Admin Sampleton", "LOCAL-SUPER-ADMIN");
  await page.goto("/admin/dashboard");
  await page.getByRole("list", { name: "Schools" }).getByRole("listitem", { name: school, exact: true }).getByRole("link", { name: "Open" }).click();
  await expect(page.getByRole("heading", { name: school, exact: true })).toBeVisible();
}

export async function makeCode(page: Page, role: "teacher" | "principal", name: string): Promise<string> {
  // Tests run side by side, so the label must be this one's own.
  const who = `${name} ${Math.random().toString(36).slice(2, 8)}`;
  await page.getByLabel(`Who is the ${role}?`).fill(who);
  await page.getByRole("button", { name: `Make ${role} code` }).click();
  return page.getByRole("list", { name: `Unused ${role} codes` }).getByRole("listitem").filter({ hasText: who }).locator(".code").innerText();
}

/** Signs up a teacher at the sample school, with a code from a super admin. */
export async function getTeacher(page: Page, browser: Browser, name: string) {
  const admin = await newPage(browser);
  await adminAt(admin, "Sample High School");
  const code = await makeCode(admin, "teacher", name);
  await admin.context().close();
  return getId(page, `${SAMPLE}/teacher`, name, code);
}
