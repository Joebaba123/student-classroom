import { expect, test } from "@playwright/test";
import { adminAt, getId, makeCode, newPage, SAMPLE, sendPictures } from "./people";

test("a new teacher waits until their ID is checked", async ({ page: teacher, browser }, info) => {
  const name = `Ms. Newcomer ${info.project.name}`;
  const shot = async (p: typeof teacher, n: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${n}.png` }); };
  const admin = await newPage(browser);
  admin.on("dialog", (d) => d.accept());
  await adminAt(admin, "Sample High School");
  await getId(teacher, `${SAMPLE}/teacher`, name, await makeCode(admin, "teacher"));
  await teacher.getByRole("link", { name: "Next: show that it's you" }).click();
  await expect(teacher.getByRole("heading", { name: "Show that it's you" })).toBeVisible();
  await shot(teacher, "pictures");
  // Every way in leads back here, and the chats' data stays closed.
  for (const path of ["/teacher/dashboard", "/teacher/messages", "/teacher/contact"]) {
    await teacher.goto(path);
    await expect(teacher).toHaveURL(/approval/);
  }
  expect((await teacher.request.get("/api/unread", { headers: { "x-side": "teacher" } })).status()).toBe(401);
  await teacher.getByRole("button", { name: "Send for approval" }).click();
  await expect(teacher.getByText("Add both pictures first.")).toBeVisible();
  await teacher.getByLabel("Picture of you", { exact: true }).setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(teacher.getByText("We couldn't open that picture")).toBeVisible();
  await sendPictures(teacher);

  const student = await newPage(browser);
  await getId(student, `${SAMPLE}/student`, "Kiwi Waitworth");
  await student.goto("/student/contact");
  await expect(student.getByRole("heading", { name: "Teachers" })).toBeVisible();
  await expect(student.getByText(name)).toHaveCount(0);

  await admin.goto("/admin/dashboard");
  await admin.getByRole("link", { name: /waiting for approval$/ }).click();
  const row = admin.getByRole("listitem", { name, exact: true });
  const selfie = row.getByRole("img", { name: `Selfie of ${name}` });
  await expect.poll(() => selfie.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(100);
  await shot(admin, "approvals");
  const address = (await selfie.getAttribute("src"))!;
  expect((await admin.request.get(address)).headers()["cache-control"]).toContain("no-store");
  // Nobody else can open the pictures, not even the teacher.
  for (const p of [teacher, student]) for (const side of ["teacher", "student", "admin"])
    expect((await p.request.get(address.replace("as=admin", `as=${side}`))).status()).toBe(404);

  await row.getByText("Ask for new pictures").click();
  await row.getByLabel("What's wrong?").selectOption("A picture is blurry or cut off");
  await row.getByRole("button", { name: "Send back" }).click();
  await expect(row).toHaveCount(0);
  await teacher.goto("/teacher/dashboard");
  await expect(teacher.getByText("A picture is blurry or cut off")).toBeVisible();
  await sendPictures(teacher);
  await admin.goto("/admin/dashboard?view=approvals");
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row).toHaveCount(0);
  expect((await admin.request.get(address)).status()).toBe(404);
  await teacher.goto("/teacher/dashboard");
  await expect(teacher.getByRole("heading", { name: "Classes I teach" })).toBeVisible();

  // Their picture is now on their own ID card, and nobody else can open it.
  await teacher.goto("/teacher/dashboard?view=id");
  const photo = teacher.getByRole("region", { name: "Teacher ID" }).locator("img");
  await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(100);
  await shot(teacher, "card");
  for (const p of [student, admin]) for (const side of ["teacher", "student", "admin"])
    expect((await p.request.get(`/api/card-photo?as=${side}`)).status()).toBe(404);
});
