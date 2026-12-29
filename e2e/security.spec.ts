import { expect, test, type Page } from "@playwright/test";
import { getId, newPage, SAMPLE, section, confirmEmail, enterCode, signOut, signUp } from "./people";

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
  await enterCode(phone);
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
  await enterCode(phone);
  await expect(phone).toHaveURL(/dashboard/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-security.png` });

  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page.getByRole("link", { name: "Get a student ID" })).toBeVisible();
  await phone.goto("/student/dashboard");
  await expect(phone.getByRole("heading", { name: "Find your school" })).toBeVisible();
});

test("a code by email: trusted devices, a forgotten password, and a new address", async ({ page, browser }, info) => {
  const shot = async (name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}.png` }); };
  await signUp(page, `${SAMPLE}/student`, "Kiwi Codeworth");
  const no = (await page.locator(".notice strong").innerText()).trim();
  await page.getByLabel("Gmail or Yahoo address").fill("someone@throwaway.test");
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByText("Use a Gmail or Yahoo address.")).toBeVisible();
  await shot("email");
  // Nobody is signed in until the code is right.
  const other = await page.context().newPage();
  await other.goto("/student/dashboard");
  await expect(other.getByRole("heading", { name: "Find your school" })).toBeVisible();
  await confirmEmail(page);
  await expect(page).toHaveURL(/welcome/);

  const signIn = async (p: Page, password: string) => {
    await p.goto(`${SAMPLE}/student/signin`);
    await p.getByLabel("Student ID").fill(no);
    await p.getByLabel("Password").fill(password);
    await p.getByRole("button", { name: "Sign in" }).click();
  };
  const out = async (p: Page) => { await p.goto("/student/dashboard"); await signOut(p); await expect(p.getByRole("link", { name: "Get a student ID" })).toBeVisible(); };
  await out(page);
  await signIn(page, "made-up-pass");
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("That code is wrong or too old")).toBeVisible();
  await shot("code");
  await page.getByLabel(/for 30 days/).check();
  await enterCode(page);
  await expect(page).toHaveURL(/dashboard/);
  await out(page);
  await signIn(page, "made-up-pass"); // Trusted now, so no code.
  await expect(page).toHaveURL(/dashboard/);

  const phone = await newPage(browser);
  await phone.goto(`${SAMPLE}/student/signin`);
  await phone.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(phone.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
  await phone.getByLabel("Student ID").fill("SC-ZZZZ99");
  await phone.getByRole("button", { name: "Send a code" }).click();
  await expect(phone.getByText("If that ID has a confirmed email")).toBeVisible();
  await phone.goto(`${SAMPLE}/student/forgot`);
  await phone.getByLabel("Student ID").fill(no);
  await phone.getByRole("button", { name: "Send a code" }).click();
  const code = await phone.getByTestId("local-code").innerText();
  await phone.getByLabel("6-digit code").fill(code);
  await phone.getByLabel("New password", { exact: true }).fill("mango-jeep-carabao");
  await phone.getByLabel("New password again").fill("mango-jeep-carabao");
  await phone.getByRole("button", { name: "Save new password" }).click();
  await expect(phone).toHaveURL(/dashboard/);
  // It signed out the other browser, which isn't trusted any more either.
  await page.goto("/student/dashboard");
  await expect(page.getByRole("heading", { name: "Find your school" })).toBeVisible();
  await signIn(page, "mango-jeep-carabao");
  await enterCode(page);
  await expect(page).toHaveURL(/dashboard/);

  await page.goto("/student/security");
  await shot("security");
  await page.getByText("Change my email").click();
  await page.getByLabel("Gmail or Yahoo address").fill("new-address@example.com");
  await page.getByLabel("Password", { exact: true }).fill("mango-jeep-carabao");
  await page.getByRole("button", { name: "Send a code there" }).click();
  await enterCode(page);
  await expect(page.getByText("n•••@example.com")).toBeVisible();
});

test("the browser refuses code slipped into a page, and the site's own still runs", async ({ page }) => {
  const blocked: string[] = [];
  page.on("console", (m) => { if (/content security policy/i.test(m.text())) blocked.push(m.text()); });
  for (const path of ["/", "/admin/signin", "/find/college", "/verify", "/no-such-page"]) {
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
