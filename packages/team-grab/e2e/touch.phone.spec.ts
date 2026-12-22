import { expect, getInput, getPin, openPreview, pickElement, test } from "./fixtures.js";

test("tapping a link to comment on it opens the composer, not the link", async ({ page, site }) => {
  await openPreview(page, site.url);
  await pickElement(page, ".buy");
  await expect(getInput(page)).toBeVisible();
  await getInput(page).fill("Too small to hit");
  await expect(page.locator("[data-team-grab-card]")).toBeInViewport({ ratio: 1 });
  await page.locator("[data-team-grab-submit]").tap();
  await expect(getPin(page, 1)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");

  await getPin(page, 1).tap();
  await expect(page.locator("[data-team-grab-card]")).toContainText("Too small to hit");
  await expect(page.locator("[data-team-grab-card]")).toBeInViewport({ ratio: 1 });
  const guide = await site.runCli("comments");
  expect(guide).toMatch(/on a \d+×\d+ touch screen/);
});
