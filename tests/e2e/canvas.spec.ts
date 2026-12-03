import { test, expect } from "@playwright/test";
test("draw, insert editable notes and emoji, then undo", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Desktop uses the custom tool rail",
  );
  await page.goto("http://127.0.0.1:4182/");
  const tools = page.getByRole("toolbar", { name: "Drawing tools" });
  await expect(tools).toBeVisible({ timeout: 60000 });
  for (const label of [
    "Select",
    "Pan",
    "Rectangle",
    "Diamond",
    "Ellipse",
    "Arrow",
    "Line",
    "Free draw",
    "Text",
    "Eraser",
  ]) {
    const button = tools.getByRole("button", { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await tools.getByRole("button", { name: "Rectangle", exact: true }).click();
  await page.mouse.move(420, 310);
  await page.mouse.down();
  await page.mouse.move(570, 405, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByLabel("Scene", { exact: true })).toContainText(
    "rectangle",
  );
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await page.getByLabel("Note text").fill("Review requirements");
  await page.getByRole("button", { name: "Insert note" }).click();
  await expect(page.getByLabel("Scene", { exact: true })).toContainText(
    "Review requirements",
  );
  await page.getByRole("button", { name: "Emoji", exact: true }).click();
  await page.getByLabel("Search emoji").fill("idea");
  await page.getByRole("button", { name: "idea", exact: true }).click();
  await expect(page.getByLabel("Scene", { exact: true })).toContainText("💡");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Scene", { exact: true })).not.toContainText(
    "💡",
  );
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.getByLabel("Scene", { exact: true })).toContainText("💡");
});
