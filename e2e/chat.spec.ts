import { expect, test, type Browser, type Page } from "@playwright/test";
import { getId, getTeacher, newPage, SAMPLE, section, confirmEmail } from "./people";

// Waiting for the other person's screen takes a few seconds each time, so these run side by side.
test.describe.configure({ mode: "parallel" });

test("a student introduces themself to a teacher in private", async ({ page: teacher, browser }, info) => {
  const name = `Ms. Olive ${info.project.name}`;
  await getTeacher(teacher, browser, name);
  const student = await newPage(browser);
  await student.goto(`${SAMPLE}/student/signup?course=humss`);
  await student.getByLabel("Last name").fill("Mocksworth");
  await student.getByLabel("First name").fill("Clover");
  await student.getByLabel("Middle initial").fill("q");
  await student.getByLabel("Suffix").selectOption("III");
  await student.getByLabel("Password").fill("made-up-pass");
  await student.getByLabel("Year or grade level").selectOption("Grade 12");
  await student.getByRole("button", { name: "Get my ID" }).click();
  await confirmEmail(student);
  await student.getByRole("link", { name: "Go to my dashboard" }).click();
  await student.getByRole("link", { name: "Contact staff" }).click();
  await student.getByRole("listitem", { name }).getByRole("button", { name: "Message" }).click();
  const box = student.getByLabel("Message", { exact: true });
  await expect(box).toHaveValue(new RegExp(`Good day, ${name}[^]*Mocksworth, Clover Q\\. III, a Grade 12 HUMSS student at Sample High School`));
  await student.getByRole("button", { name: "Send" }).click();
  await expect(box).toHaveValue("");

  await teacher.goto("/teacher/messages");
  await teacher.getByRole("link", { name: /Mocksworth, Clover Q/ }).click();
  await expect(teacher.locator(".thread-head")).toContainText("Grade 12 · HUMSS");
  await expect(teacher.locator(".msg")).toContainText("I would like to introduce myself");
  // Only the first message is written for them.
  await student.reload();
  await expect(box).toHaveValue("");
  await student.goto("/student/details");
  await student.getByLabel("Course or strand").selectOption("ABM");
  await student.getByRole("button", { name: "Save my details" }).click();
  await expect(student.getByText("Saved.")).toBeVisible();
  await student.goto("/student/dashboard");
  await section(student, "My ID");
  await expect(student.locator(".idcard")).toContainText("Grade 12 ABM");
});

/** Puts two new students in one group chat, and returns the second one's page. */
async function groupChat(page: Page, browser: Browser, group: string): Promise<Page> {
  const friend = await newPage(browser);
  await Promise.all([getId(page, `${SAMPLE}/student`, "Papaya Mocksworth"), getId(friend, `${SAMPLE}/student`, "Turnip Testerly")]);
  for (const p of [page, friend]) {
    await p.goto("/student/dashboard");
    await section(p, "Join a class");
    await p.getByLabel("Class code").fill("ENG-9TB");
    await p.getByRole("button", { name: "Join class" }).click();
    await expect(p.getByRole("heading", { name: "Groups" })).toBeVisible();
  }
  await section(page, "New group");
  await page.getByLabel("New group name").fill(group);
  await page.getByRole("button", { name: "Create group" }).click();
  await page.getByRole("button", { name: "Group chat" }).click();
  await friend.reload();
  await friend.getByRole("listitem", { name: group }).getByRole("button", { name: "Join group" }).click();
  await friend.getByRole("button", { name: "Group chat" }).click();
  await expect(friend.getByLabel("Message", { exact: true })).toBeVisible();
  return friend;
}

test("a group votes, reacts and pins", async ({ page, browser }, info) => {
  const friend = await groupChat(page, browser, `Votes ${info.project.name}`);
  await page.getByRole("button", { name: "Start a poll" }).click();
  await page.getByLabel("Question").fill("Meet when?");
  await page.getByLabel("Choice 1").fill("Friday");
  await page.getByLabel("Choice 2").fill("Saturday");
  await page.getByRole("button", { name: "Send poll" }).click();
  await friend.getByRole("button", { name: /^Saturday/ }).click();
  await expect(page.getByRole("button", { name: "Saturday 1" })).toBeVisible();

  await friend.getByRole("button", { name: /^Options for the message/ }).click();
  await friend.getByRole("button", { name: "React with 🎉" }).click();
  await expect(page.getByRole("button", { name: "🎉 from Testerly, Turnip" })).toBeVisible();
  await page.getByRole("button", { name: /^Options for the message/ }).click();
  await page.getByRole("button", { name: "Pin", exact: true }).click();
  await expect(friend.getByRole("region", { name: "Pinned messages" })).toContainText("Meet when?");
  // Nothing is cut off on a small screen.
  expect(await page.getByRole("list", { name: "Messages" }).evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a group replies, picks someone and deletes", async ({ page, browser }, info) => {
  page.on("dialog", (d) => d.accept());
  const friend = await groupChat(page, browser, `Replies ${info.project.name}`);
  await page.getByLabel("Message", { exact: true }).fill("Meet when?");
  await page.keyboard.press("Enter");
  await friend.getByRole("button", { name: /^Options for the message/ }).click();
  await friend.getByRole("button", { name: "Reply" }).click();
  await friend.getByLabel("Message", { exact: true }).fill("Saturday please");
  await friend.keyboard.press("Enter");
  await expect(page.locator("blockquote")).toContainText("Meet when?");
  await friend.getByRole("button", { name: "Pick a student at random" }).click();
  await expect(page.locator(".msg").getByText(/Picked at random: (Mocksworth, Papaya|Testerly, Turnip)/)).toBeVisible();

  await page.getByRole("button", { name: "Options for the message from you" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(friend.locator(".msg").getByText("Message deleted").first()).toBeVisible();
  await expect(friend.locator(".msg").getByText("Meet when?")).toHaveCount(0);
});
