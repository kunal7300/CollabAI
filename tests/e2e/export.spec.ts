import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("downloads PNG, SVG, JSON and PDF with real content", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Download verification is device independent",
  );
  test.setTimeout(90000);
  await page.goto("http://127.0.0.1:4182");
  const tools = page.getByRole("toolbar", { name: "Drawing tools" });
  await tools.getByRole("button", { name: "Rectangle", exact: true }).click();
  await page.mouse.move(440, 270);
  await page.mouse.down();
  await page.mouse.move(590, 390, { steps: 10 });
  await page.mouse.up();
  await expect(page.getByLabel("Scene", { exact: true })).toContainText(
    "rectangle",
  );
  for (const f of ["png", "svg", "excalidraw", "pdf"]) {
    const dl = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Export " + f, exact: true })
      .click();
    const file = await dl,
      bytes = await readFile((await file.path())!);
    if (f === "png") expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    if (f === "svg") expect(bytes.toString()).toContain("<svg");
    if (f === "pdf") expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    if (f === "excalidraw")
      expect(JSON.parse(bytes.toString()).elements[0].type).toBe("rectangle");
  }
});
