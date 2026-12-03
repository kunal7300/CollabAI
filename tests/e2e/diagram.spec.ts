import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("canvas menu keeps its controls without Excalidraw social links", async ({ page }) => {
  await page.goto("http://127.0.0.1:4182");
  await page.getByTestId("main-menu-trigger").click();
  await expect(page.getByText("Canvas background")).toBeVisible();
  await expect(page.getByText("GitHub")).toHaveCount(0);
  await expect(page.getByText("Follow us")).toHaveCount(0);
  await expect(page.getByText("Discord chat")).toHaveCount(0);
});
test("AI preview inserts editable nodes and bound arrows in the real canvas", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4182");
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Insert test diagram" }).click();
  await expect(page.getByLabel("Scene", { exact: true })).toContainText(
    "Decision recorded",
  );
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export excalidraw", exact: true })
    .click();
  const bytes = await readFile((await (await downloaded).path())!);
  const elements = JSON.parse(bytes.toString()).elements as {
    id: string;
    type: string;
    text?: string;
    startBinding?: { elementId: string };
    endBinding?: { elementId: string };
    x: number;
    y: number;
    points?: [number, number][];
  }[];
  const arrow = elements.find((e) => e.type === "arrow");
  expect(
    elements.some(
      (e) => e.id === arrow?.startBinding?.elementId && e.type === "rectangle",
    ),
  ).toBe(true);
  expect(
    elements.some(
      (e) => e.id === arrow?.endBinding?.elementId && e.type === "ellipse",
    ),
  ).toBe(true);
  expect(
    elements.some((e) => e.type === "text" && e.text === "Review request"),
  ).toBe(true);
  expect(arrow?.x).toBeGreaterThan(50);
  expect(arrow?.points?.[1]?.[0]).toBeGreaterThan(0);
  const label = elements.find(
    (e) => e.type === "text" && e.text === "Approved",
  );
  expect(label?.x).toBeGreaterThan(50);
});
