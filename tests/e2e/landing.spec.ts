import { test, expect } from "@playwright/test";
test("landing matches layout and routes to account entry", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: "Build clearer ideas on an AI whiteboard.",
    }),
  ).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.getByRole("link", { name: "Workflow", exact: true }).click();
  await expect(page).toHaveURL(/#workflow$/);
  await expect(
    page.getByRole("heading", {
      name: "A landing place for the work before the work.",
    }),
  ).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "Create your first board" }).click();
  await expect(page).toHaveURL(/sign-in/);
});
