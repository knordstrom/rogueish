import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readServerConfig } from "../src/config.js";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()!();
  }
});

function tempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "rogueish-config-"));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function clientDirectory(name = "dist"): string {
  const directory = join(tempDirectory(), name);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "index.html"), "<!doctype html>");
  return directory;
}

function tlsFiles(): { certPath: string; keyPath: string } {
  const directory = tempDirectory();
  const certPath = join(directory, "cert.pem");
  const keyPath = join(directory, "key.pem");
  writeFileSync(certPath, "certificate placeholder");
  writeFileSync(keyPath, "key placeholder");
  return { certPath, keyPath };
}

describe("server configuration", () => {
  it("uses local HTTP defaults when no environment is set", () => {
    const directory = tempDirectory();
    const config = readServerConfig({
      env: {},
      cwd: directory,
      defaultStaticDirectory: join(directory, "missing-dist"),
    });

    expect(config).toEqual({
      host: "127.0.0.1",
      port: 3000,
      dbPath: join(directory, "data", "rogueish.sqlite"),
      staticDir: undefined,
      tls: undefined,
    });
  });

  it("serves a default client build when its index.html exists", () => {
    const directory = tempDirectory();
    const buildDirectory = clientDirectory();
    const config = readServerConfig({
      env: {},
      cwd: directory,
      defaultStaticDirectory: buildDirectory,
    });

    expect(config.staticDir).toBe(buildDirectory);
  });

  it("applies host, port, database, and an explicit static directory", () => {
    const directory = tempDirectory();
    const buildDirectory = join(directory, "client-build");
    mkdirSync(buildDirectory);
    writeFileSync(join(buildDirectory, "index.html"), "<!doctype html>");
    const config = readServerConfig({
      env: {
        HOST: " 0.0.0.0 ",
        PORT: " 8443 ",
        ROGUEISH_DB_PATH: "var/rogueish.sqlite",
        ROGUEISH_STATIC_DIR: "client-build",
      },
      cwd: directory,
      defaultStaticDirectory: join(directory, "missing-dist"),
    });

    expect(config.host).toBe("0.0.0.0");
    expect(config.port).toBe(8443);
    expect(config.dbPath).toBe(join(directory, "var", "rogueish.sqlite"));
    expect(config.staticDir).toBe(buildDirectory);
  });

  it("keeps the in-memory database sentinel for local tests", () => {
    const directory = tempDirectory();
    const config = readServerConfig({
      env: { ROGUEISH_DB_PATH: ":memory:" },
      cwd: directory,
      defaultStaticDirectory: join(directory, "missing-dist"),
    });

    expect(config.dbPath).toBe(":memory:");
  });

  it("allows an ephemeral port", () => {
    const directory = tempDirectory();
    const config = readServerConfig({
      env: { PORT: "0" },
      cwd: directory,
      defaultStaticDirectory: join(directory, "missing-dist"),
    });

    expect(config.port).toBe(0);
  });

  it.each(["abc", "-1", "65536", "1.5", "3000x"])("rejects the invalid port %s", (port) => {
    const directory = tempDirectory();

    expect(() =>
      readServerConfig({
        env: { PORT: port },
        cwd: directory,
        defaultStaticDirectory: join(directory, "missing-dist"),
      }),
    ).toThrow("PORT must be an integer between 0 and 65535.");
  });

  it("rejects an explicit static directory without a built index.html", () => {
    const directory = tempDirectory();
    mkdirSync(join(directory, "client-build"));

    expect(() =>
      readServerConfig({
        env: { ROGUEISH_STATIC_DIR: "client-build" },
        cwd: directory,
        defaultStaticDirectory: join(directory, "missing-dist"),
      }),
    ).toThrow("ROGUEISH_STATIC_DIR must point to a built client directory containing index.html");
  });

  it("ignores blank static and database settings", () => {
    const directory = tempDirectory();
    const buildDirectory = clientDirectory();
    const config = readServerConfig({
      env: { ROGUEISH_STATIC_DIR: "  ", ROGUEISH_DB_PATH: "  " },
      cwd: directory,
      defaultStaticDirectory: buildDirectory,
    });

    expect(config.staticDir).toBe(buildDirectory);
    expect(config.dbPath).toBe(join(directory, "data", "rogueish.sqlite"));
  });

  it("enables TLS only when both certificate and key are configured", () => {
    const directory = tempDirectory();
    const { certPath, keyPath } = tlsFiles();
    const config = readServerConfig({
      env: { ROGUEISH_TLS_CERT: certPath, ROGUEISH_TLS_KEY: keyPath },
      cwd: directory,
      defaultStaticDirectory: join(directory, "missing-dist"),
    });

    expect(config.tls).toEqual({ certPath, keyPath });
  });

  it("resolves relative TLS paths against the working directory", () => {
    const directory = tempDirectory();
    const certPath = join(directory, "cert.pem");
    const keyPath = join(directory, "key.pem");
    writeFileSync(certPath, "certificate placeholder");
    writeFileSync(keyPath, "key placeholder");
    const config = readServerConfig({
      env: { ROGUEISH_TLS_CERT: "cert.pem", ROGUEISH_TLS_KEY: "key.pem" },
      cwd: directory,
      defaultStaticDirectory: join(directory, "missing-dist"),
    });

    expect(config.tls).toEqual({ certPath, keyPath });
  });

  it("rejects certificate configuration without a key", () => {
    const directory = tempDirectory();
    const { certPath } = tlsFiles();

    expect(() =>
      readServerConfig({
        env: { ROGUEISH_TLS_CERT: certPath },
        cwd: directory,
        defaultStaticDirectory: join(directory, "missing-dist"),
      }),
    ).toThrow("Set both ROGUEISH_TLS_CERT and ROGUEISH_TLS_KEY, or neither for HTTP.");
  });

  it("rejects key configuration without a certificate", () => {
    const directory = tempDirectory();
    const { keyPath } = tlsFiles();

    expect(() =>
      readServerConfig({
        env: { ROGUEISH_TLS_KEY: keyPath },
        cwd: directory,
        defaultStaticDirectory: join(directory, "missing-dist"),
      }),
    ).toThrow("Set both ROGUEISH_TLS_CERT and ROGUEISH_TLS_KEY, or neither for HTTP.");
  });

  it("rejects a missing certificate file", () => {
    const directory = tempDirectory();
    const { keyPath } = tlsFiles();

    expect(() =>
      readServerConfig({
        env: {
          ROGUEISH_TLS_CERT: join(directory, "missing.pem"),
          ROGUEISH_TLS_KEY: keyPath,
        },
        cwd: directory,
        defaultStaticDirectory: join(directory, "missing-dist"),
      }),
    ).toThrow("ROGUEISH_TLS_CERT must point to an existing file");
  });

  it("rejects a TLS path that is a directory", () => {
    const directory = tempDirectory();
    const { keyPath } = tlsFiles();

    expect(() =>
      readServerConfig({
        env: { ROGUEISH_TLS_CERT: directory, ROGUEISH_TLS_KEY: keyPath },
        cwd: directory,
        defaultStaticDirectory: join(directory, "missing-dist"),
      }),
    ).toThrow("ROGUEISH_TLS_CERT must point to a file");
  });
});
