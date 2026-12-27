import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { readTlsCredentials } from "../src/config.js";

const opensslAvailable = spawnSync("openssl", ["version"], { stdio: "ignore" }).status === 0;
const cleanups: Array<() => void | Promise<void>> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!();
  }
});

function tempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "rogueish-tls-"));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function certificatePair(): { certPath: string; keyPath: string } {
  const directory = tempDirectory();
  const certPath = join(directory, "cert.pem");
  const keyPath = join(directory, "key.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      keyPath,
      "-out",
      certPath,
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
    ],
    { stdio: "ignore" },
  );
  return { certPath, keyPath };
}

function getHttps(port: number, path: string): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      { host: "127.0.0.1", port, path, rejectUnauthorized: false },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => resolve({ statusCode: response.statusCode ?? 0, body }));
      },
    );
    request.on("error", reject);
  });
}

(opensslAvailable ? describe : describe.skip)("TLS credentials", () => {
  it("loads a certificate and key and serves the API over HTTPS", async () => {
    const paths = certificatePair();
    const credentials = readTlsCredentials(paths);
    const app = buildApp({ dbPath: ":memory:", https: credentials });
    cleanups.push(() => app.close());

    await app.listen({ host: "127.0.0.1", port: 0 });
    const address = app.server.address();

    expect(address && typeof address === "object").toBe(true);
    const port = typeof address === "object" && address !== null ? address.port : 0;
    const response = await getHttps(port, "/health");

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ ok: true, name: "rogueish" });
  });

  it("rejects an unreadable certificate or key path", () => {
    const directory = tempDirectory();
    const certPath = join(directory, "cert.pem");
    const keyPath = join(directory, "key.pem");
    writeFileSync(certPath, "certificate");
    writeFileSync(keyPath, "key");

    expect(() => readTlsCredentials({ certPath: join(directory, "missing.pem"), keyPath })).toThrow(
      "Could not read the TLS certificate or key",
    );
  });

  it("rejects an empty certificate or key", () => {
    const directory = tempDirectory();
    const certPath = join(directory, "cert.pem");
    const keyPath = join(directory, "key.pem");
    writeFileSync(certPath, "certificate");
    writeFileSync(keyPath, "");

    expect(() => readTlsCredentials({ certPath, keyPath })).toThrow(
      "The TLS certificate and key must not be empty.",
    );
  });

  it("rejects certificate material Node's TLS stack cannot load", () => {
    const directory = tempDirectory();
    const certPath = join(directory, "cert.pem");
    const keyPath = join(directory, "key.pem");
    writeFileSync(certPath, "not a certificate");
    writeFileSync(keyPath, "not a key");

    expect(() => readTlsCredentials({ certPath, keyPath })).toThrow(
      "The TLS certificate or key could not be loaded",
    );
  });
});
