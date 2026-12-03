import { Router } from "express";
import { z } from "zod";
import { agentInputSchema } from "@collabai/shared";
import type { GeminiEngine } from "@collabai/ai-engine";
import type { Database } from "../db/index.js";
import { approveChanges, proposeChanges } from "../services/agent.js";
import { HttpError } from "../middleware/errors.js";
export function agentRoutes(
  db: Database,
  engine: Pick<GeminiEngine, "text"> | undefined,
  model: string,
  cost: number,
) {
  const router = Router();
  router.post("/modify", async (req, res) => {
    const input = agentInputSchema.parse(req.body);
    if (!engine)
      throw new HttpError(
        503,
        "AI_UNAVAILABLE",
        "Configure Gemini to preview board changes.",
      );
    res.json({
      success: true,
      data: await proposeChanges(
        db,
        res.locals.user.id,
        input,
        engine,
        model,
        cost,
      ),
    });
  });
  router.post("/apply", async (req, res) => {
    const input = z
      .strictObject({
        workspaceId: z.uuid(),
        proposalId: z.uuid(),
        approve: z.literal(true),
      })
      .parse(req.body);
    res.json({
      success: true,
      data: await approveChanges(
        db,
        res.locals.user.id,
        input.workspaceId,
        input.proposalId,
      ),
    });
  });
  return router;
}
