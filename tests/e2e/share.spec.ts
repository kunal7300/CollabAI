import { test, expect } from "@playwright/test";
import { createApp } from "../../backend/src/app.js";
import { readEnv } from "../../backend/src/config/env.js";
import { testDatabase } from "../integration/postgres.js";
import request from "supertest";
test("read-only share renders its board and document and respects revocation", async ({
  page,
}) => {
  test.setTimeout(90000);
  const storage = await testDatabase();
  try {
    const app = createApp(readEnv({}), {
      database: storage.db,
      identify: async () => ({
        clerkId: "e2e-writer",
        name: "Writer",
        email: "writer@example.test",
        imageUrl: null,
      }),
    });
    const owner = { Authorization: "Bearer fixture" };
    const board = (
      await request(app)
        .post("/api/workspaces")
        .set(owner)
        .send({ name: "Shared plan" })
        .expect(201)
    ).body.data;
    await request(app)
      .patch("/api/workspaces/" + board.id)
      .set(owner)
      .send({
        expectedVersion: board.sceneVersion,
        documentContent: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Review before launch" }],
            },
          ],
        },
      })
      .expect(200);
    const link = (
      await request(app)
        .post("/api/sharing")
        .set(owner)
        .send({ workspaceId: board.id })
        .expect(201)
    ).body.data;
    await page.route("**/api/sharing/view/**", async (route) => {
      const response = await request(app).get(
        new URL(route.request().url()).pathname,
      );
      await route.fulfill({
        status: response.status,
        contentType: "application/json",
        body: JSON.stringify(response.body),
      });
    });
    await page.goto("/share/" + link.token);
    await expect(
      page.getByRole("heading", { name: "Shared plan" }),
    ).toBeVisible();
    await expect(page.locator("canvas").first()).toBeVisible();
    await expect(
      page.getByRole("toolbar", { name: "Drawing tools" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Doc", exact: true }).click();
    await expect(page.getByLabel("Document content")).toHaveText(
      "Review before launch",
    );
    await expect(page.getByLabel("Document content")).toHaveAttribute(
      "contenteditable",
      "false",
    );
    await request(app)
      .delete("/api/sharing/" + link.id)
      .set(owner)
      .expect(200);
    await page.reload();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("revoked");
  } finally {
    await storage.close();
  }
});
