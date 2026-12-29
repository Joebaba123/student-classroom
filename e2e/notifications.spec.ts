import { expect, test } from "@playwright/test";
import { getId, getTeacher, newPage, SAMPLE, section } from "./people";

test("messages notify the other person without a refresh, and a teacher reads a group chat", async ({ page: teacher, browser }, info) => {
  const name = `Ms. Notify ${info.project.name}`;
  await getTeacher(teacher, browser, name);
  await teacher.goto("/teacher/dashboard");
  await section(teacher, "New class");
  await teacher.getByLabel("New class name").fill("Fake Alerts");
  await teacher.getByRole("button", { name: "Create class" }).click();
  const code = await teacher.getByTestId("class-code").innerText();
  const student = await newPage(browser);
  await getId(student, `${SAMPLE}/student`, "Clover Bellworth");
  await student.goto("/student/dashboard");
  await section(student, "Join a class");
  await student.getByLabel("Class code").fill(code);
  await student.getByRole("button", { name: "Join class" }).click();
  await section(student, "New group");
  await student.getByLabel("New group name").fill("Team Bell");
  await student.getByRole("button", { name: "Create group" }).click();
  await student.getByRole("button", { name: "Group chat" }).click();
  await expect(student.getByText(/Your teacher can read this group chat/)).toBeVisible();
  await student.getByLabel("Message", { exact: true }).fill("Our secret plan");
  await student.getByRole("button", { name: "Send" }).click();
  await expect(student.locator(".mine")).toBeVisible();

  // The teacher's page stays open the whole time.
  await student.goto("/student/contact");
  await student.getByRole("listitem", { name }).getByRole("button", { name: "Message" }).click();
  for (const text of ["First question", "Second question"]) {
    await student.getByLabel("Message", { exact: true }).fill(text);
    await student.getByRole("button", { name: "Send" }).click();
    await expect(student.locator(".mine").filter({ hasText: text })).toBeVisible();
  }
  await student.goto("/student/dashboard");
  await expect(teacher.getByLabel("2 unread")).toBeVisible();
  await expect(teacher).toHaveTitle(/^\(2\) /);
  await teacher.getByRole("link", { name: "New message from Bellworth, Clover" }).click();
  await expect(teacher.locator(".msg").getByText("Second question")).toBeVisible();
  await teacher.getByLabel("Message", { exact: true }).fill("My answer");
  await teacher.getByRole("button", { name: "Send" }).click();
  await expect(student.getByLabel("1 unread")).toBeVisible();
  await expect(student.getByRole("link", { name: `New message from ${name}` })).toBeVisible();
  await expect(teacher.getByLabel(/^\d+ unread$/)).toHaveCount(0);

  await teacher.goto("/teacher/dashboard");
  await teacher.getByRole("link", { name: "Fake Alerts" }).click();
  await section(teacher, "Groups");
  await teacher.getByRole("listitem", { name: "Team Bell" }).getByRole("button", { name: "View chat" }).click();
  await expect(teacher.locator(".msg").getByText("Our secret plan")).toBeVisible();
  await expect(teacher.getByLabel("Message", { exact: true })).toHaveCount(0);
  if (process.env.SHOTS) {
    await teacher.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-watch.png` });
    await student.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-notify.png` });
  }
});
