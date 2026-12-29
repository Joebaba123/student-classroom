import { expect, test } from "@playwright/test";
import { getId, newPage, SAMPLE, section } from "./people";

test("change a password, and sign out everywhere", async ({ page, browser }) => {
  const no = await getId(page, `${SAMPLE}/student`, "Kiwi Lockwood");
  const phone = await newPage(browser);
  const signIn = async (password: string) => {
    await phone.goto(`${SAMPLE}/student/signin`);
    await phone.getByLabel("Student ID").fill(no);
    await phone.getByLabel("Password").fill(password);
    await phone.getByRole("button", { name: "Sign in" }).click();
  };
  await signIn("made-up-pass");
  await expect(phone).toHaveURL(/dashboard/);

  await page.goto("/student/security");
  await expect(page.getByText("On 2 browsers")).toBeVisible();
  const change = async (now: string, next: string) => {
    await page.getByLabel("Current password").fill(now);
    await page.getByLabel("New password", { exact: true }).fill(next);
    await page.getByLabel("New password again").fill(next);
    await page.getByRole("button", { name: "Change password" }).click();
  };
  await change("made-up-pass", "password123");
  await expect(page.getByText("too easy to guess")).toBeVisible();
  await change("made-up-pass", "mango-jeep-carabao");
  await expect(page.getByText("Password changed")).toBeVisible();
  await expect(page.getByText("Only on this browser")).toBeVisible();
  await phone.goto("/student/dashboard");
  await expect(phone.getByRole("heading", { name: "Find your school" })).toBeVisible();
  await signIn("made-up-pass");
  await expect(phone.getByText("don't match")).toBeVisible();
  await signIn("mango-jeep-carabao");
  await expect(phone).toHaveURL(/dashboard/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-security.png` });

  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page.getByRole("link", { name: "Get a student ID" })).toBeVisible();
  await phone.goto("/student/dashboard");
  await expect(phone.getByRole("heading", { name: "Find your school" })).toBeVisible();
});

test("the browser refuses code slipped into a page, and the site's own still runs", async ({ page }) => {
  const blocked: string[] = [];
  page.on("console", (m) => { if (/content security policy/i.test(m.text())) blocked.push(m.text()); });
  for (const path of ["/", "/admin/signin", "/find/college", "/no-such-page"]) {
    const res = await page.goto(path);
    expect(res?.headers()["content-security-policy"]).toContain("'strict-dynamic'");
  }
  await getId(page, `${SAMPLE}/student`, "Kiwi Shieldson");
  await page.goto("/student/dashboard");
  await section(page, "My ID");
  expect(blocked).toEqual([]);
  await page.evaluate(() => { document.body.insertAdjacentHTML("beforeend", `<img src="data:," onerror="window.hacked = true">`); });
  await expect.poll(() => blocked.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});
