import { test, expect } from "@playwright/test";
test("document edits survive tab switches and reload and export Markdown", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4182/document.html");
  const doc = page.getByRole("textbox", { name: "Document content" });
  await doc.fill("Design notes");
  await page.getByRole("button", { name: "Switch tab" }).click();
  await expect(doc).toBeHidden();
  await page.getByRole("button", { name: "Switch tab" }).click();
  await expect(doc).toHaveText("Design notes");
  await page.reload();
  await expect(doc).toHaveText("Design notes");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("document.md");
});
