import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { logger } from "./logger";

export type BotConfig = {
  whitelist: string;
  dryRun: boolean;
  headless: boolean;
  pollSeconds: number;
};

export type BotState =
  | "stopped"
  | "starting"
  | "running"
  | "stopping"
  | "failed"
  | "disconnected";

export type BotStatus = {
  state: BotState;
  pid: number | null;
  message?: string;
  sessionExists: boolean;
  historyLineCount: number;
  config: BotConfig & {
    historyFile: string;
    historyLineCount: number;
  };
};

const historyFile = "my_chat_history.txt";
const configFile = ".whatsapp-bot-config.json";
const maxLogLines = 400;
const defaultConfig: BotConfig = {
  whitelist: "",
  dryRun: true,
  headless: true,
  pollSeconds: 2,
};

function workspaceRoot(): string {
  const candidates = [
    process.cwd(),
    resolve(import.meta.dirname, "../../.."),
  ];
  const root = candidates.find((candidate) =>
    existsSync(resolve(candidate, "main.py")),
  );
  if (!root) {
    throw new Error("Could not locate main.py from the API server.");
  }
  return root;
}

const root = workspaceRoot();
const configPath = resolve(root, configFile);
const sessionPath = resolve(root, ".whatsapp-session");
const historyPath = resolve(root, historyFile);

function readConfig(): BotConfig {
  try {
    const parsed = JSON.parse(readFileSync(configPath, "utf8")) as Partial<BotConfig>;
    return {
      whitelist: typeof parsed.whitelist === "string" ? parsed.whitelist : defaultConfig.whitelist,
      dryRun: typeof parsed.dryRun === "boolean" ? parsed.dryRun : defaultConfig.dryRun,
      headless: typeof parsed.headless === "boolean" ? parsed.headless : defaultConfig.headless,
      pollSeconds:
        typeof parsed.pollSeconds === "number" && parsed.pollSeconds >= 1 && parsed.pollSeconds <= 30
          ? parsed.pollSeconds
          : defaultConfig.pollSeconds,
    };
  } catch {
    return { ...defaultConfig };
  }
}

function historyLineCount(): number {
  if (!existsSync(historyPath)) return 0;
  const contents = readFileSync(historyPath, "utf8");
  return contents ? contents.split(/\r?\n/).length : 0;
}

function appendLines(target: string[], chunk: Buffer | string): void {
  const lines = chunk.toString().split(/\r?\n/).filter(Boolean);
  target.push(...lines);
  if (target.length > maxLogLines) target.splice(0, target.length - maxLogLines);
}

class BotManager {
  private child: ChildProcessWithoutNullStreams | null = null;
  private state: BotState = "stopped";
  private message = "The bot is idle and will not read or send messages.";
  private logs: string[] = [];
  private config: BotConfig = readConfig();

  getStatus(): BotStatus {
    const lines = historyLineCount();
    return {
      state: this.state,
      pid: this.child?.pid ?? null,
      message: this.message,
      sessionExists: existsSync(sessionPath),
      historyLineCount: lines,
      config: {
        ...this.config,
        historyFile,
        historyLineCount: lines,
      },
    };
  }

  getLogs(): string[] {
    return [...this.logs];
  }

  updateConfig(next: BotConfig): BotStatus {
    this.config = {
      whitelist: next.whitelist.trim(),
      dryRun: Boolean(next.dryRun),
      headless: Boolean(next.headless),
      pollSeconds: Math.min(30, Math.max(1, Number(next.pollSeconds))),
    };
    writeFileSync(configPath, `${JSON.stringify(this.config, null, 2)}\n`, { mode: 0o600 });
    this.addLog("Configuration saved from the web control room.");
    this.message = "Configuration saved. Restart the bot to apply changes.";
    return this.getStatus();
  }

  start(): BotStatus {
    if (this.child && this.child.exitCode === null && !this.child.killed) {
      throw new Error("Bot is already running.");
    }

    this.logs = [];
    this.state = "starting";
    this.message = "Opening a local WhatsApp Web session.";
    const child = spawn("uv", ["run", "main.py"], {
      cwd: root,
      env: {
        ...process.env,
        PYTHONUNBUFFERED: "1",
        WHATSAPP_WHITELIST: this.config.whitelist,
        DRY_RUN: this.config.dryRun ? "1" : "0",
        WHATSAPP_HEADLESS: this.config.headless ? "1" : "0",
        POLL_SECONDS: String(this.config.pollSeconds),
      },
    });
    this.child = child;
    this.addLog("Starting bot process from the web control room.");
    child.stdout.on("data", (chunk) => this.handleOutput(chunk));
    child.stderr.on("data", (chunk) => this.handleOutput(chunk));
    child.on("spawn", () => {
      this.state = "running";
      this.message = this.config.dryRun
        ? "Running safely in dry-run mode."
        : "Running with sending enabled.";
    });
    child.on("error", (error) => {
      this.state = "failed";
      this.message = error.message;
      this.addLog(`Process error: ${error.message}`);
    });
    child.on("close", (code, signal) => {
      const disconnected = this.logs.some((line) =>
        /disconnected|re-?scan|not connected/i.test(line),
      );
      this.child = null;
      if (this.state === "stopping" || code === 0) {
        this.state = "stopped";
        this.message = "The bot is stopped.";
      } else if (disconnected) {
        this.state = "disconnected";
        this.message = "WhatsApp disconnected. A QR re-scan is required.";
      } else {
        this.state = "failed";
        this.message = `Bot exited with ${signal ? `signal ${signal}` : `code ${code ?? "unknown"}`}.`;
      }
      this.addLog(`Bot process ended (${signal ?? `code ${code ?? "unknown"}`}).`);
      logger.info({ code, signal, state: this.state }, "WhatsApp bot process ended");
    });
    return this.getStatus();
  }

  stop(): BotStatus {
    if (!this.child || this.child.exitCode !== null) {
      this.state = "stopped";
      this.message = "The bot is stopped.";
      return this.getStatus();
    }
    this.state = "stopping";
    this.message = "Stopping the bot safely.";
    this.addLog("Stop requested from the web control room.");
    this.child.kill("SIGTERM");
    return this.getStatus();
  }

  private handleOutput(chunk: Buffer | string): void {
    appendLines(this.logs, chunk);
    const latest = this.logs[this.logs.length - 1] ?? "";
    if (/disconnected|re-?scan/i.test(latest)) {
      this.state = "disconnected";
      this.message = "WhatsApp disconnected. A QR re-scan is required.";
    }
  }

  private addLog(line: string): void {
    appendLines(this.logs, line);
  }
}

export const botManager = new BotManager();