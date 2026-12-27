import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, request as playwrightRequest, test } from "@playwright/test";
import type { APIRequestContext, Browser, Page } from "@playwright/test";

const repoRoot = resolve(fileURLToPath(new URL("../../", import.meta.url)));
const serverEntry = join(repoRoot, "server/dist/index.js");
const backupCli = join(repoRoot, "server/dist/cli/backup.js");
const restoreCli = join(repoRoot, "server/dist/cli/restore.js");
const clientDirectory = join(repoRoot, "dist");
const snapshotPath = join(repoRoot, "tests/e2e/act4-snapshot.json");

interface ProductionServer {
  child: ChildProcess;
  output: string;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

async function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolvePort(port);
      });
    });
  });
}

async function startProductionServer(port: number, dbPath: string): Promise<ProductionServer> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: String(port),
    ROGUEISH_DB_PATH: dbPath,
    ROGUEISH_STATIC_DIR: clientDirectory,
  };
  delete env.ROGUEISH_TLS_CERT;
  delete env.ROGUEISH_TLS_KEY;

  const child = spawn(process.execPath, [serverEntry], {
    cwd: repoRoot,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const server: ProductionServer = { child, output: "" };
  child.stdout?.on("data", (chunk) => {
    server.output += String(chunk);
  });
  child.stderr?.on("data", (chunk) => {
    server.output += String(chunk);
  });

  const deadline = Date.now() + 20_000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`the production server exited during startup\n${server.output}`);
    }

    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);

      if (response.status === 200) {
        return server;
      }
    } catch {
      // The listener is not ready yet.
    }

    await delay(50);
  }

  child.kill("SIGKILL");
  throw new Error(`the production server did not answer /health\n${server.output}`);
}

async function stopProductionServer(server: ProductionServer): Promise<void> {
  if (server.child.exitCode !== null || server.child.signalCode !== null) {
    return;
  }

  const exited = once(server.child, "exit");
  server.child.kill("SIGTERM");
  const result = await Promise.race([exited, delay(10_000).then(() => null)]);

  if (result === null) {
    server.child.kill("SIGKILL");
    await exited;
    throw new Error(`the production server did not shut down gracefully\n${server.output}`);
  }

  expect(result[0], `server exit code\n${server.output}`).toBe(0);
}

function runNode(script: string, args: string[]): ReturnType<typeof spawnSync> {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
  });

  if (result.error) {
    throw result.error;
  }

  return result;
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const sizes = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    viewport: window.innerWidth,
  }));

  expect(sizes.document).toBeLessThanOrEqual(sizes.viewport);
  expect(sizes.body).toBeLessThanOrEqual(sizes.viewport);
}

async function openRecoveryCode(page: Page, key: string, slotLabel: string): Promise<void> {
  await page.getByTestId("games-button").click();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games).toBeVisible();
  await games.getByLabel("Use a recovery code").fill(key);
  await games.getByRole("button", { name: "Use code" }).click();
  await expect(games.getByRole("heading", { name: slotLabel })).toBeVisible();
  await expect(games.getByRole("button", { name: `Play ${slotLabel}` })).toBeVisible();
}

async function verifyRecoveryAtViewport(
  browser: Browser,
  baseUrl: string,
  key: string,
  viewport: { width: number; height: number } | null,
): Promise<void> {
  const context = await browser.newContext(viewport ? { viewport } : {});

  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    await openRecoveryCode(page, key, "Drill Run");
    await expectNoHorizontalOverflow(page);
  } finally {
    await context.close();
  }
}

test("the production server serves the client, survives a restart, and restores player and slots", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);

  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const workspace = mkdtempSync(join(tmpdir(), "rogueish-e2e-drill-"));
  const dbPath = join(workspace, "rogueish.sqlite");
  const backupPath = join(workspace, "rogueish-backup.sqlite");
  const key = randomBytes(32).toString("base64url");
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as unknown;
  let api: APIRequestContext | undefined;
  let server: ProductionServer | undefined;

  try {
    server = await startProductionServer(port, dbPath);

    await page.goto(`${baseUrl}/some/client/route`);
    await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
    await expectNoHorizontalOverflow(page);

    api = await playwrightRequest.newContext({ baseURL: baseUrl });
    const registered = await api.post("/v1/players", { data: { key } });
    expect(registered.status()).toBe(200);

    const created = await api.post("/v1/games", {
      headers: { "idempotency-key": randomUUID() },
      data: { label: "Drill Run", snapshot },
    });
    expect(created.status()).toBe(201);

    await page.goto(baseUrl);
    await openRecoveryCode(page, key, "Drill Run");
    await expectNoHorizontalOverflow(page);

    const backup = runNode(backupCli, ["--db", dbPath, "--out", backupPath]);
    expect(backup.status, String(backup.stderr)).toBe(0);

    await stopProductionServer(server);
    server = await startProductionServer(port, dbPath);
    await verifyRecoveryAtViewport(browser, baseUrl, key, page.viewportSize());

    const deleted = await api.delete("/v1/player");
    expect(deleted.status()).toBe(200);
    await stopProductionServer(server);
    server = undefined;

    const unsafe = runNode(restoreCli, ["--db", dbPath, "--backup", backupPath]);
    expect(unsafe.status).not.toBe(0);
    expect(String(unsafe.stderr)).toContain("--yes");

    const restored = runNode(restoreCli, ["--db", dbPath, "--backup", backupPath, "--yes"]);
    expect(restored.status, String(restored.stderr)).toBe(0);

    server = await startProductionServer(port, dbPath);
    await verifyRecoveryAtViewport(browser, baseUrl, key, page.viewportSize());
  } finally {
    if (server) {
      try {
        await stopProductionServer(server);
      } catch {
        server.child.kill("SIGKILL");
      }
    }

    if (api) {
      await api.dispose();
    }

    rmSync(workspace, { recursive: true, force: true });
  }
});
