import { test, expect } from "@playwright/test";

test.use({ locale: "fr-FR" });

test("all composer workshops share one note-name preference without changing the piece", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/studio/#/compose");
  const by = (id: string) => page.getByTestId(id);
  await by("scene-ocean").click();
  await page.waitForTimeout(500);
  await by("play").click();
  const toggle = page.locator(".panel").getByRole("switch", { name: "Nom des notes" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  const data = () => page.evaluate(() => localStorage.getItem("museeka.studio.pieces.v1"));
  const before = await data();
  for (const gesture of ["light", "journey", "theme", "stars", "wheel", "tide", "loop"]) {
    await by("gesture-" + gesture).click();
    await expect(by("pitch-names")).toContainText("Ré");
    await toggle.click();
    await expect(by("pitch-names")).toHaveCount(0);
    await expect(page.locator(".drawing .note-tag, .rosette .note-tag")).toHaveCount(0);
    await toggle.click();
  }
  await page.setViewportSize({ width: 375, height: 790 });
  await by("interpret").click();
  const editor = page.locator("dialog");
  await expect(editor.locator(".roll-name").first()).toBeVisible();
  await editor.getByRole("switch").click();
  await expect(editor.locator(".roll-name")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await page.waitForTimeout(450);
  await by("gesture-theme").click();
  await expect(page.locator(".stage .note-tag")).toHaveCount(0);
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(by("pitch-names")).toContainText("Ré");
  await expect(page.locator(".stage .note-tag").first()).toBeVisible();
  expect(await data()).toBe(before);
  expect(errors).toEqual([]);
});

test("note names adapt to English and work when local storage is blocked", async ({ browser }) => {
  const page = await browser.newPage({ locale: "en-US" });
  try {
    await page.addInitScript(() => {
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        if (key.includes("noteNames")) throw new Error("blocked");
        return read.call(this, key);
      };
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.includes("noteNames")) throw new Error("blocked");
        return write.call(this, key, value);
      };
    });
    await page.goto("/studio/#/compose");
    await page.getByTestId("scene-ocean").click();
    const toggle = page.getByRole("switch", { name: "Note names" });
    await expect(page.getByTestId("pitch-names")).toHaveText("D");
    await page.waitForTimeout(450);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  } finally {
    await page.close();
  }
});
