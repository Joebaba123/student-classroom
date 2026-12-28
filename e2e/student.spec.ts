import { expect, test, type Page } from "@playwright/test";

async function getId(page: Page, name: string): Promise<string> {
  await page.goto("/signup");
  await page.getByLabel("Made-up name").fill(name);
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Get my ID" }).click();
  await expect(page).toHaveURL(/welcome/);
  return page.getByTestId("student-no").innerText();
}

async function joinClass(page: Page, code: string) {
  await page.goto("/dashboard");
  await page.getByLabel("Class code").fill(code);
  await page.getByRole("button", { name: "Join class" }).click();
}

test("get an ID, join a class, see it on the dashboard, sign back in", async ({ page }) => {
  const no = await getId(page, "Kiwi Sampleton");
  expect(no).toMatch(/^SC-\w{6}$/);
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await expect(page.getByText("No classes yet")).toBeVisible();

  await joinClass(page, "wrong-1");
  await expect(page.getByText("No class uses that code")).toBeVisible();
  await expect(page.getByLabel("Class code")).toHaveValue("wrong-1");
  await joinClass(page, "math-7k2");
  await expect(page.getByRole("heading", { name: "General Mathematics" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Get a student ID" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/signin/);
  await page.getByLabel("Student or teacher ID").fill(no.toLowerCase());
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("link", { name: "General Mathematics" })).toBeVisible();
});

test("two classmates form a group and message each other", async ({ page, browser }, info) => {
  const group = `Team ${info.project.name}`;
  const friend = await (await browser.newContext()).newPage();
  await getId(page, "Papaya Mocksworth");
  await getId(friend, "Turnip Testerly");
  await joinClass(page, "ICT-3HV");
  await expect(page.getByRole("heading", { name: "Groups" })).toBeVisible();
  await page.getByLabel("New group name").fill(group);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByText("Your group")).toBeVisible();

  await joinClass(friend, "ICT-3HV");
  await friend.getByRole("listitem", { name: group }).getByRole("button", { name: "Join group" }).click();
  await friend.getByRole("button", { name: "Group chat" }).click();
  await page.getByRole("button", { name: "Group chat" }).click();
  await expect(page.getByText("No messages yet")).toBeVisible();

  await page.getByLabel("Message", { exact: true }).fill("<b>Kumusta</b>, group!");
  await page.getByRole("button", { name: "Send" }).click();
  // Arrives by polling, and shows markup as plain text.
  await expect(friend.getByText("<b>Kumusta</b>, group!")).toBeVisible();
  await friend.getByLabel("Message", { exact: true }).fill("Hello back");
  await friend.keyboard.press("Enter");
  await expect(page.getByText("Hello back")).toHaveCount(1);
});

test("a stranger can't open someone else's class or chat", async ({ page, browser, request }) => {
  await getId(page, "Radish Pretendo");
  await joinClass(page, "SCI-4QX");
  await expect(page).toHaveURL(/classes/);
  const classUrl = page.url();
  await page.getByRole("button", { name: "Open class chat" }).click();
  await expect(page).toHaveURL(/messages\/\d+/);
  const chatUrl = page.url();

  const stranger = await (await browser.newContext()).newPage();
  await getId(stranger, "Nobody Fictional");
  for (const url of [classUrl, chatUrl]) {
    await stranger.goto(url);
    await expect(stranger.getByText("We can't find that page")).toBeVisible();
  }
  const api = chatUrl.replace("/messages/", "/api/messages/");
  expect((await stranger.request.get(api)).status()).toBe(400);
  expect((await request.get(api)).status()).toBe(401);
});
