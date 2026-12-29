import { expect, test, type Page } from "@playwright/test";
import { getId as signUp, SAMPLE, section, signOut, enterCode } from "./people";

const getId = (page: Page, name: string) => signUp(page, `${SAMPLE}/student`, name);

async function joinClass(page: Page, code: string) {
  await page.goto("/student/dashboard");
  await section(page, "Join a class");
  await page.getByLabel("Class code").fill(code);
  await page.getByRole("button", { name: "Join class" }).click();
}

test("get an ID, join a class, see it on the dashboard, sign back in", async ({ page }) => {
  const no = await getId(page, "Kiwi Sampleton");
  expect(no).toMatch(/^SC-\w{6}$/);
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await expect(page.getByText("No classes yet")).toBeVisible();

  await joinClass(page, "wrong-1");
  await expect(page.getByText("No class at your school uses that code")).toBeVisible();
  await expect(page.getByLabel("Class code")).toHaveValue("wrong-1");
  await joinClass(page, "math-7k2");
  await expect(page.getByRole("heading", { name: "General Mathematics" })).toBeVisible();

  await signOut(page);
  await expect(page.getByRole("link", { name: "Get a student ID" })).toBeVisible();
  await page.goto("/student/dashboard");
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: "Yes, continue" }).click();
  await page.getByRole("link", { name: "I'm a student" }).click();
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("textbox", { name: "Student ID" }).fill(no.toLowerCase());
  await page.getByLabel("Password").fill("made-up-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await enterCode(page);
  await expect(page.getByRole("link", { name: "General Mathematics" })).toBeVisible();
});

test("two classmates form a group and message each other", async ({ page, browser }, info) => {
  const group = `Team ${info.project.name}`;
  const friend = await (await browser.newContext()).newPage();
  await getId(page, "Papaya Mocksworth");
  await getId(friend, "Turnip Testerly");
  await joinClass(page, "ICT-3HV");
  await expect(page.getByRole("heading", { name: "Groups" })).toBeVisible();
  await section(page, "New group");
  await page.getByLabel("New group name").fill(group);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByText("Your group")).toBeVisible();

  await joinClass(friend, "ICT-3HV");
  await friend.getByRole("listitem", { name: group }).getByRole("button", { name: "Join group" }).click();
  await friend.getByRole("button", { name: "Group chat" }).click();
  await page.getByRole("button", { name: "Group chat" }).click();
  await expect(page.getByText("No messages yet. Say hello.")).toBeVisible();

  await page.getByLabel("Message", { exact: true }).fill("<b>Kumusta</b>, group!");
  await page.getByRole("button", { name: "Send" }).click();
  // Arrives by polling, and shows markup as plain text.
  await expect(friend.locator(".msg").getByText("<b>Kumusta</b>, group!")).toBeVisible();
  await friend.getByLabel("Message", { exact: true }).fill("Hello back");
  await friend.keyboard.press("Enter");
  await expect(page.locator(".msg").getByText("Hello back")).toHaveCount(1);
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
  const api = chatUrl.replace("/student/messages/", "/api/messages/");
  const headers = { "x-side": "student" };
  expect((await stranger.request.get(api, { headers })).status()).toBe(400);
  expect((await request.get(api, { headers })).status()).toBe(401);
});
