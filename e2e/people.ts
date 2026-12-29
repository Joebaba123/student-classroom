import { expect, type Browser, type Page } from "@playwright/test";

export const SAMPLE = "/s/sample-high-school";
export const newPage = async (browser: Browser) => (await browser.newContext()).newPage();

/** On a small screen, opens the menu. A wide screen has none. */
async function openMenu(page: Page): Promise<boolean> {
  const button = page.locator(".menu-button");
  await button.waitFor({ state: "attached" });
  if (!(await button.isVisible())) return false;
  await button.click();
  return true;
}

/** Goes to one part of the page, with the menu on a small screen or the sidebar on a wide one. */
export async function section(page: Page, name: string) {
  const link = (list: string) => page.locator(`${list} a`).filter({ hasText: new RegExp(`^${name}$`) });
  await link(".side-sections").waitFor({ state: "attached" });
  const small = await openMenu(page);
  const chosen = link(small ? ".menu-list" : ".side-sections");
  await chosen.click();
  await expect(chosen).toHaveAttribute("aria-current", "true");
  if (small) await expect(chosen).toBeHidden();
}

export async function signOut(page: Page) {
  await openMenu(page);
  await page.getByRole("button", { name: "Sign out" }).click();
}

/** How the site shows a student's name: "Kiwi Sampleton" becomes "Sampleton, Kiwi". */
export const shown = (name: string) => name.replace(/^(.*) (\S+)$/, "$2, $1");

/** Fills in a student's name, and the first course and year if the school has any. */
export async function fillStudent(page: Page, name: string) {
  const [last, first] = shown(name).split(", ");
  await page.getByLabel("Last name").fill(last);
  await page.getByLabel("First name").fill(first);
  const course = page.getByLabel("Course or strand");
  if (!(await course.count())) return;
  if (!(await course.inputValue())) await course.selectOption("STEM");
  await page.getByLabel("Year or grade level").selectOption({ index: 1 });
}

/** Fills in the sign-up form at an entrance such as "/admin" or "/s/some-school/teacher". */
export async function signUp(page: Page, entrance: string, name: string, code?: string) {
  await page.goto(`${entrance}/signup`);
  if (entrance.endsWith("/student")) await fillStudent(page, name);
  else await page.getByLabel("Made-up name").fill(name);
  if (code !== undefined) await page.getByLabel(/code$/).fill(code);
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Get my ID" }).click();
}

/** Types the emailed code, which the page shows when the site runs locally. */
export async function enterCode(page: Page) {
  await page.getByLabel("6-digit code").fill(await page.getByTestId("local-code").innerText());
  await page.getByRole("button", { name: "Continue" }).click();
}

/** The step after sign-up. Every person gets their own made-up address. */
export async function confirmEmail(page: Page, email = `made-up-${Math.random().toString(36).slice(2, 12)}@example.com`) {
  await page.getByLabel("Gmail or Yahoo address").fill(email);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await enterCode(page);
  return email;
}

export async function getId(page: Page, entrance: string, name: string, code?: string): Promise<string> {
  await signUp(page, entrance, name, code);
  await confirmEmail(page);
  await expect(page).toHaveURL(/welcome/);
  return page.getByTestId("student-no").innerText();
}

/** Sends two made-up pictures from the ID check page. */
export async function sendPictures(page: Page) {
  await page.goto(`/${new URL(page.url()).pathname.split("/")[1]}/approval`);
  const picture = { name: "sample.png", mimeType: "image/png", buffer: await page.screenshot() };
  for (const label of ["Picture of your valid ID", "Picture of you"]) {
    await page.getByLabel(label, { exact: true }).setInputFiles(picture);
    await expect(page.getByRole("img", { name: `Your ${label.toLowerCase()}`, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for approval" })).toBeVisible();
}

/** Lets new staff in, from another tab of someone who may. */
export async function approve(reviewer: Page, side: "admin" | "principal", name: string) {
  const tab = await reviewer.context().newPage();
  tab.on("dialog", (d) => d.accept());
  await tab.goto(`/${side}/dashboard?view=approvals`);
  const row = tab.getByRole("listitem", { name, exact: true });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row).toHaveCount(0);
  await tab.close();
}

/** Opens a school as a new super admin. */
export async function adminAt(page: Page, school: string) {
  await getId(page, "/admin", "Admin Sampleton", "LOCAL-SUPER-ADMIN");
  await page.goto("/admin/dashboard");
  await page.getByRole("list", { name: "Schools" }).getByRole("listitem", { name: school, exact: true }).getByRole("link", { name: "Open" }).click();
  // The list of schools has this heading and these buttons too, so wait for the school's own page.
  await expect(page).toHaveURL(/school=\d+/);
  await expect(page.getByRole("heading", { name: school, exact: true, level: 1 })).toBeVisible();
}

export async function makeCode(page: Page, role: "teacher" | "principal"): Promise<string> {
  await section(page, "Codes");
  await page.getByRole("button", { name: `Make a ${role} code` }).click();
  const code = await page.getByText(`New ${role} code for`).locator("..").getByTestId("new-code").innerText();
  await expect(page.getByRole("list", { name: `Unused ${role} codes` })).toContainText(code);
  return code;
}

/** Signs up a teacher at the sample school, with a code from a super admin. */
export async function getTeacher(page: Page, browser: Browser, name: string) {
  const admin = await newPage(browser);
  await adminAt(admin, "Sample High School");
  const code = await makeCode(admin, "teacher");
  const no = await getId(page, `${SAMPLE}/teacher`, name, code);
  await sendPictures(page);
  await approve(admin, "admin", name);
  await admin.context().close();
  await page.goto("/teacher/welcome");
  return no;
}
