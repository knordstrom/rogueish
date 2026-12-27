#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { once } from "node:events";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const serverEntry = join(root, "server/dist/index.js");
const clientDirectory = join(root, "dist");
const cliDirectory = join(root, "server/dist/cli");
const snapshotPath = join(root, "tests/e2e/act4-snapshot.json");
const keep = process.argv.includes("--keep");

if (!existsSync(serverEntry) || !existsSync(join(clientDirectory, "index.html"))) {
  console.error("Build first: pnpm build:all");
  process.exit(1);
}

function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

async function freePort() {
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

function request(baseUrl, method, path, options = {}) {
  return new Promise((resolveRequest, reject) => {
    const url = new URL(path, baseUrl);
    const transport = url.protocol === "https:" ? https : http;
    const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
    const headers = {
      ...(method === "GET" || method === "HEAD" ? {} : { origin: baseUrl }),
      ...(payload === undefined
        ? {}
        : {
            "content-type": "application/json",
            "content-length": String(Buffer.byteLength(payload)),
          }),
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...options.headers,
    };
    const req = transport.request(
      url,
      {
        method,
        headers,
        ...(url.protocol === "https:" ? { rejectUnauthorized: false } : {}),
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json;
          try {
            json = text.length === 0 ? undefined : JSON.parse(text);
          } catch {
            json = undefined;
          }
          resolveRequest({ status: res.statusCode, headers: res.headers, text, json });
        });
      },
    );
    req.on("error", reject);
    if (payload !== undefined) {
      req.write(payload);
    }
    req.end();
  });
}

function cookieFrom(response) {
  const header = response.headers["set-cookie"];
  const value = Array.isArray(header) ? header[0] : header;
  assert.equal(typeof value, "string", "response did not set a session cookie");
  return value.split(";")[0];
}

async function waitForHealth(baseUrl, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;

  while (Date.now() < deadline) {
    try {
      const response = await request(baseUrl, "GET", "/health");

      if (response.status === 200) {
        return;
      }
    } catch (error) {
      lastError = error;
    }

    await delay(50);
  }

  throw new Error(`server did not answer /health: ${lastError?.message ?? "timeout"}`);
}

function startServer(dbPath, port, baseUrl, production) {
  return new Promise((resolveStart, reject) => {
    const env = {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(port),
      ROGUEISH_DB_PATH: dbPath,
      ROGUEISH_STATIC_DIR: clientDirectory,
    };
    delete env.ROGUEISH_TRUST_PROXY;
    delete env.ROGUEISH_TRUSTED_ORIGINS;
    delete env.ROGUEISH_SECURE_COOKIES;
    delete env.ROGUEISH_HSTS;
    delete env.ROGUEISH_RATE_LIMIT_IDENTITY_MAX;
    delete env.ROGUEISH_RATE_LIMIT_SAVE_MAX;
    delete env.ROGUEISH_RATE_LIMIT_WINDOW_MS;
    delete env.ROGUEISH_RATE_LIMIT_MAX_ENTRIES;

    if (production) {
      env.ROGUEISH_PRODUCTION = "true";
      env.ROGUEISH_PUBLIC_ORIGIN = baseUrl;
    } else {
      env.ROGUEISH_PRODUCTION = "false";
      delete env.ROGUEISH_PUBLIC_ORIGIN;
    }
    const child = spawn(process.execPath, [serverEntry], {
      cwd: root,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const output = { stdout: "", stderr: "" };
    let settled = false;
    const timer = setTimeout(() => {
      fail(new Error("timed out waiting for the server to listen"));
    }, 20_000);

    function fail(error) {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);
      child.kill("SIGKILL");
      reject(error);
    }

    function onEarlyExit(code, signal) {
      fail(
        new Error(
          `server exited before listening (code ${code}, signal ${signal})\n${output.stdout}${output.stderr}`,
        ),
      );
    }

    child.once("exit", onEarlyExit);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk) => {
      output.stdout += chunk;
      const match = output.stdout.match(/\[rogueish\] listening on (https?:\/\/\S+)/);

      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        child.off("exit", onEarlyExit);
        const url = match[1].replace(/\/$/, "");
        waitForHealth(url)
          .then(() => resolveStart({ child, url, output }))
          .catch((error) => fail(error));
      }
    });
    child.stderr.on("data", (chunk) => {
      output.stderr += chunk;
    });
  });
}

async function stopServer(server) {
  const { child } = server;

  if (child.exitCode !== null || child.signalCode !== null) {
    return { code: child.exitCode, signal: child.signalCode };
  }

  const exited = once(child, "exit").then(([code, signal]) => ({ code, signal }));
  child.kill("SIGTERM");
  const result = await Promise.race([exited, delay(10_000).then(() => null)]);

  if (result === null) {
    child.kill("SIGKILL");
    await exited;
    throw new Error(`server did not shut down gracefully\n${server.output.stderr}`);
  }

  assert.equal(result.code, 0, `server exited with code ${result.code}\n${server.output.stderr}`);
  return result;
}

function runCli(script, args) {
  return spawnSync(process.execPath, [join(cliDirectory, script), ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

function printServerLog(server) {
  for (const line of server.output.stdout.split("\n").filter(Boolean)) {
    console.log(`[drill] server: ${line}`);
  }
}

async function main() {
  const workspace = mkdtempSync(join(tmpdir(), "rogueish-drill-"));
  const dbPath = join(workspace, "rogueish.sqlite");
  const backupPath = join(workspace, "rogueish-backup.sqlite");
  const key = randomBytes(32).toString("base64url");
  const clientInstanceId = "drill-client-0001";
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
  const tlsEnabled = Boolean(process.env.ROGUEISH_TLS_CERT || process.env.ROGUEISH_TLS_KEY);
  const port = await freePort();
  const baseUrl = `${tlsEnabled ? "https" : "http"}://127.0.0.1:${port}`;
  let server;
  let failed = false;

  try {
    console.log(`[drill] workspace ${workspace}`);
    console.log(`[drill] mode ${tlsEnabled ? "production HTTPS" : "development HTTP"}`);

    server = await startServer(dbPath, port, baseUrl, tlsEnabled);
    printServerLog(server);

    const home = await request(baseUrl, "GET", "/");
    assert.equal(home.status, 200);
    assert.match(String(home.headers["content-type"]), /^text\/html/);
    assert.match(home.text, /<div id="root"><\/div>/);

    const deepLink = await request(baseUrl, "GET", "/deep/drill/link?from=drill");
    assert.equal(deepLink.status, 200);
    assert.equal(deepLink.text, home.text);
    assert.equal(deepLink.headers["cache-control"], "no-cache");

    const assetPath = home.text.match(/src="(\/assets\/[^"]+\.js)"/);
    assert.ok(assetPath, "the built index.html did not reference an asset");
    const asset = await request(baseUrl, "GET", assetPath[1]);
    assert.equal(asset.status, 200);
    assert.match(String(asset.headers["content-type"]), /^text\/javascript/);
    assert.match(String(asset.headers["cache-control"]), /immutable/);

    const traversal = await request(baseUrl, "GET", "/..%2f..%2fetc%2fpasswd");
    assert.equal(traversal.status, 400);
    assert.doesNotMatch(traversal.text, /root:/);
    console.log("[drill] production static client, SPA fallback, and traversal rejection passed");

    const registered = await request(baseUrl, "POST", "/v1/players", { body: { key } });
    assert.equal(registered.status, 200);
    const playerId = registered.json.playerId;
    const cookie = cookieFrom(registered);

    const created = await request(baseUrl, "POST", "/v1/games", {
      cookie,
      headers: { "idempotency-key": randomUUID() },
      body: { label: "Drill Run", snapshot },
    });
    assert.equal(created.status, 201);
    const slotId = created.json.slot.id;

    const lease = await request(baseUrl, "POST", `/v1/games/${slotId}/lease`, {
      cookie,
      headers: { "idempotency-key": randomUUID() },
      body: { action: "acquire", clientInstanceId },
    });
    assert.equal(lease.status, 200);
    const fencingToken = lease.json.lease.fencingToken;

    const updatedSnapshot = structuredClone(snapshot);
    updatedSnapshot.game.turns = 7;
    const saved = await request(baseUrl, "PUT", `/v1/games/${slotId}`, {
      cookie,
      headers: { "idempotency-key": randomUUID() },
      body: { expectedRevision: 1, fencingToken, clientInstanceId, snapshot: updatedSnapshot },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.slot.revision, 2);

    const backup = runCli("backup.js", ["--db", dbPath, "--out", backupPath]);
    assert.equal(backup.status, 0, backup.stderr);
    const backupResult = JSON.parse(backup.stdout);
    assert.ok(backupResult.bytes > 0);
    console.log("[drill] online backup while the server was running passed");

    const backupHash = sha256(backupPath);
    const duplicate = runCli("backup.js", ["--db", dbPath, "--out", backupPath]);
    assert.notEqual(duplicate.status, 0);
    assert.match(duplicate.stderr, /already exists/);
    assert.equal(sha256(backupPath), backupHash);
    console.log("[drill] backup failure edge refused to overwrite the existing backup");

    await stopServer(server);
    server = await startServer(dbPath, port, baseUrl, tlsEnabled);
    console.log("[drill] restart after clean shutdown passed");

    const restartedSession = await request(server.url, "POST", "/v1/sessions", {
      body: { key },
    });
    assert.equal(restartedSession.status, 200);
    assert.equal(restartedSession.json.playerId, playerId);
    let restartedCookie = cookieFrom(restartedSession);
    const restartedGames = await request(server.url, "GET", "/v1/games", {
      cookie: restartedCookie,
    });
    assert.equal(restartedGames.status, 200);
    assert.equal(restartedGames.json.slots.length, 1);
    assert.equal(restartedGames.json.slots[0].id, slotId);
    assert.equal(restartedGames.json.slots[0].revision, 2);
    const restartedSlot = await request(server.url, "GET", `/v1/games/${slotId}`, {
      cookie: restartedCookie,
    });
    assert.equal(restartedSlot.status, 200);
    assert.equal(restartedSlot.json.snapshot.game.turns, 7);
    console.log("[drill] player, slot, and saved progress survived the restart");

    const deleted = await request(server.url, "DELETE", "/v1/player", { cookie: restartedCookie });
    assert.equal(deleted.status, 200);
    const gone = await request(server.url, "GET", "/v1/games", { cookie: restartedCookie });
    assert.equal(gone.status, 401);
    await stopServer(server);
    server = undefined;
    console.log("[drill] player and slots deleted before the restore");

    const unsafe = runCli("restore.js", ["--db", dbPath, "--backup", backupPath]);
    assert.notEqual(unsafe.status, 0);
    assert.match(unsafe.stderr, /--yes/);
    server = await startServer(dbPath, port, baseUrl, tlsEnabled);
    const stillDeleted = await request(server.url, "POST", "/v1/sessions", {
      body: { key },
    });
    assert.equal(stillDeleted.status, 401);
    await stopServer(server);
    server = undefined;
    console.log("[drill] unsafe restore without --yes was rejected and left the live data alone");

    const restored = runCli("restore.js", ["--db", dbPath, "--backup", backupPath, "--yes"]);
    assert.equal(restored.status, 0, restored.stderr);
    const restoreResult = JSON.parse(restored.stdout);
    assert.ok(restoreResult.safetyCopyPath, "restore did not create a safety copy");
    assert.ok(existsSync(restoreResult.safetyCopyPath));

    server = await startServer(dbPath, port, baseUrl, tlsEnabled);
    const restoredSession = await request(server.url, "POST", "/v1/sessions", {
      body: { key },
    });
    assert.equal(restoredSession.status, 200);
    assert.equal(restoredSession.json.playerId, playerId);
    restartedCookie = cookieFrom(restoredSession);
    const restoredGames = await request(server.url, "GET", "/v1/games", {
      cookie: restartedCookie,
    });
    assert.equal(restoredGames.status, 200);
    assert.equal(restoredGames.json.slots.length, 1);
    assert.equal(restoredGames.json.slots[0].id, slotId);
    assert.equal(restoredGames.json.slots[0].revision, 2);
    const restoredSlot = await request(server.url, "GET", `/v1/games/${slotId}`, {
      cookie: restartedCookie,
    });
    assert.equal(restoredSlot.status, 200);
    assert.equal(restoredSlot.json.snapshot.game.turns, 7);
    await stopServer(server);
    server = undefined;
    console.log("[drill] player, slot, and saved progress survived restore and restart");
    console.log(`[drill] PASS (${baseUrl})`);
  } catch (error) {
    failed = true;
    console.error(`[drill] FAILED: ${error instanceof Error ? error.message : String(error)}`);

    if (server) {
      try {
        await stopServer(server);
      } catch {
        // Keep the original failure as the reportable error.
      }
    }

    console.error(`[drill] workspace kept at ${workspace}`);
    process.exitCode = 1;
  } finally {
    if (!keep && !failed) {
      rmSync(workspace, { recursive: true, force: true });
    } else if (keep) {
      console.log(`[drill] workspace kept at ${workspace}`);
    }
  }
}

await main();
