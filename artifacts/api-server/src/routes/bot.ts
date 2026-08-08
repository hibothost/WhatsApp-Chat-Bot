import { Router, type IRouter } from "express";
import {
  GetBotLogsResponse,
  GetBotStatusResponse,
  StartBotResponse,
  StopBotResponse,
  UpdateBotConfigBody,
  UpdateBotConfigResponse,
} from "@workspace/api-zod";
import { botManager } from "../lib/bot-manager";

const router: IRouter = Router();

router.get("/bot/status", (_req, res): void => {
  res.json(GetBotStatusResponse.parse(botManager.getStatus()));
});

router.put("/bot/config", (req, res): void => {
  const parsed = UpdateBotConfigBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  res.json(UpdateBotConfigResponse.parse(botManager.updateConfig(parsed.data)));
});

router.post("/bot/start", (req, res): void => {
  try {
    res.json(StartBotResponse.parse(botManager.start()));
  } catch (error) {
    res.status(409).json({ error: error instanceof Error ? error.message : "Bot is already running." });
  }
});

router.post("/bot/stop", (_req, res): void => {
  res.json(StopBotResponse.parse(botManager.stop()));
});

router.get("/bot/logs", (_req, res): void => {
  res.json(GetBotLogsResponse.parse({ lines: botManager.getLogs() }));
});

export default router;