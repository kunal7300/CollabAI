import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../backend/src/app.js";
import { envSchema } from "../../backend/src/config/env.js";
import { responseSchema, healthSchema } from "@collabai/shared";
const app = createApp();
describe("API foundation", () => {
  it("returns the shared liveness contract with request ID", async () => {
    const res = await request(app).get("/api/health").expect(200);
    expect(responseSchema(healthSchema).parse(res.body).success).toBe(true);
    expect(res.headers["x-request-id"]).toBeTruthy();
  });
  it("withholds cross-origin access from unknown origins", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://untrusted.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
  it("uses a stable error envelope", async () => {
    const res = await request(app).get("/missing").expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
  it("rejects invalid port and origin", () => {
    expect(envSchema.safeParse({ PORT: 99999 }).success).toBe(false);
    expect(
      envSchema.safeParse({ FRONTEND_ORIGIN: "http://localhost:3000/path" })
        .success,
    ).toBe(false);
  });
});
