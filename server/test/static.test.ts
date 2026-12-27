import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { APP_NAME, APP_VERSION } from "@rogueish/shared";
import { buildApp } from "../src/app.js";
import { StaticSite, cacheControlFor, contentTypeFor, isApiPath } from "../src/static.js";

const parent = mkdtempSync(join(tmpdir(), "rogueish-static-"));
const root = join(parent, "client");
const secret = join(parent, "secret.txt");
const indexHtml =
  '<!doctype html><html><body><div id="root"></div><script type="module" src="/assets/app-abc123.js"></script></body></html>';

let app: ReturnType<typeof buildApp>;

function write(relative: string, contents: string | Buffer): void {
  const path = join(root, relative);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, contents);
}

beforeAll(async () => {
  mkdirSync(join(root, "assets"), { recursive: true });
  write("index.html", indexHtml);
  write("assets/app-abc123.js", "console.log('client');");
  write("assets/app-abc123.css", "body { color: white; }");
  write("assets/logo.svg", "<svg></svg>");
  write("assets/data.bin", Buffer.from([0, 1, 2, 255]));
  write("favicon.ico", Buffer.from([0, 0, 1, 0]));
  writeFileSync(secret, "do not serve this");
  symlinkSync(secret, join(root, "assets", "escape.txt"));
  app = buildApp({ dbPath: ":memory:", staticDir: root });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  rmSync(parent, { recursive: true, force: true });
});

describe("production static client", () => {
  it("serves index.html at the root with HTML content type and revalidation caching", async () => {
    const response = await app.inject({ method: "GET", url: "/" });

    expect(response.statusCode).toBe(200);
    expect(response.body).toBe(indexHtml);
    expect(response.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(response.headers["cache-control"]).toBe("no-cache");
  });

  it("falls back to the SPA for non-API GET routes with a query string", async () => {
    const response = await app.inject({ method: "GET", url: "/deep/client/route?from=test" });

    expect(response.statusCode).toBe(200);
    expect(response.body).toBe(indexHtml);
    expect(response.headers["cache-control"]).toBe("no-cache");
  });

  it("serves hashed JavaScript assets with the correct type and immutable caching", async () => {
    const response = await app.inject({ method: "GET", url: "/assets/app-abc123.js" });

    expect(response.statusCode).toBe(200);
    expect(response.body).toBe("console.log('client');");
    expect(response.headers["content-type"]).toBe("text/javascript; charset=utf-8");
    expect(response.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  });

  it("serves CSS, SVG, and binary files with their own content types", async () => {
    const css = await app.inject({ method: "GET", url: "/assets/app-abc123.css" });
    const svg = await app.inject({ method: "GET", url: "/assets/logo.svg" });
    const binary = await app.inject({ method: "GET", url: "/assets/data.bin" });
    const icon = await app.inject({ method: "GET", url: "/favicon.ico" });

    expect(css.headers["content-type"]).toBe("text/css; charset=utf-8");
    expect(svg.headers["content-type"]).toBe("image/svg+xml");
    expect(binary.headers["content-type"]).toBe("application/octet-stream");
    expect(binary.rawPayload).toEqual(Buffer.from([0, 1, 2, 255]));
    expect(icon.headers["content-type"]).toBe("image/x-icon");
    expect(icon.headers["cache-control"]).toBe("no-cache");
  });

  it("answers HEAD requests with headers and no body", async () => {
    const response = await app.inject({ method: "HEAD", url: "/assets/app-abc123.js" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("text/javascript; charset=utf-8");
    expect(response.headers["content-length"]).toBe("22");
    expect(response.rawPayload.length).toBe(0);
  });

  it("keeps health and API behavior unchanged, including API 404s", async () => {
    const health = await app.inject({ method: "GET", url: "/health" });
    const unauthenticated = await app.inject({ method: "GET", url: "/v1/games" });
    const unknownApi = await app.inject({ method: "GET", url: "/v1/nope" });
    const unknownHealth = await app.inject({ method: "GET", url: "/health/nope" });
    const postRoute = await app.inject({ method: "POST", url: "/some/route" });

    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ ok: true, name: APP_NAME, version: APP_VERSION });
    expect(unauthenticated.statusCode).toBe(401);
    expect(unauthenticated.json()).toMatchObject({ code: "unauthenticated" });
    expect(unknownApi.statusCode).toBe(404);
    expect(unknownApi.json()).toEqual({
      message: "Route GET:/v1/nope not found",
      error: "Not Found",
      statusCode: 404,
    });
    expect(unknownHealth.statusCode).toBe(404);
    expect(unknownHealth.headers["content-type"]).toContain("application/json");
    expect(postRoute.statusCode).toBe(404);
    expect(postRoute.headers["content-type"]).toContain("application/json");
  });

  it("falls back to index.html for a missing asset name", async () => {
    const response = await app.inject({ method: "GET", url: "/assets/missing.js" });

    expect(response.statusCode).toBe(200);
    expect(response.body).toBe(indexHtml);
  });

  it("rejects traversal that reaches the static handler", async () => {
    for (const url of [
      "/assets/..%2f..%2fsecret.txt",
      "/..%5csecret.txt",
      "/%2e%2e%2fsecret.txt",
      "/assets/%2e%2e%2fsecret.txt",
      "/%2e%2e%5csecret.txt",
      "/..%2fsecret.txt",
    ]) {
      const response = await app.inject({ method: "GET", url });

      expect(response.statusCode, url).toBe(400);
      expect(response.json(), url).toMatchObject({ code: "invalid_path" });
      expect(response.body).not.toContain("do not serve this");
    }
  });

  it("never serves a file outside the root after HTTP dot-segment normalization", async () => {
    for (const url of [
      "/%2e%2e/secret.txt",
      "/../secret.txt",
      "/assets/%2e%2e/%2e%2e/secret.txt",
    ]) {
      const response = await app.inject({ method: "GET", url });

      expect(response.body, url).not.toContain("do not serve this");
      expect([200, 400], url).toContain(response.statusCode);

      if (response.statusCode === 200) {
        expect(response.body, url).toBe(indexHtml);
      }
    }
  });

  it("rejects malformed percent encoding before or inside the static handler", async () => {
    const response = await app.inject({ method: "GET", url: "/%E0%A4%A" });

    expect(response.statusCode).toBe(400);
    expect(response.body).not.toContain("do not serve this");
  });

  it("rejects a symlink that points outside the client directory", async () => {
    const response = await app.inject({ method: "GET", url: "/assets/escape.txt" });

    expect(response.statusCode).toBe(400);
    expect(response.body).not.toContain("do not serve this");
  });

  it("treats a directory request as an SPA route", async () => {
    const response = await app.inject({ method: "GET", url: "/assets/" });

    expect(response.statusCode).toBe(200);
    expect(response.body).toBe(indexHtml);
  });

  it("does not serve index.html for encoded API or health prefixes", async () => {
    for (const url of [
      "/%76%31/not-a-route",
      "/v1/%6Eope",
      "/%68ealth/not-a-route",
      "/health/%6Eope",
    ]) {
      const response = await app.inject({ method: "GET", url });

      expect(response.statusCode, url).toBe(404);
      expect(response.headers["content-type"], url).toContain("application/json");
      expect(response.body, url).not.toBe(indexHtml);
    }
  });
});

describe("static site helpers", () => {
  it("maps known extensions and falls back to octet-stream", () => {
    expect(contentTypeFor("/x/index.html")).toBe("text/html; charset=utf-8");
    expect(contentTypeFor("/x/app.JS")).toBe("text/javascript; charset=utf-8");
    expect(contentTypeFor("/x/font.woff2")).toBe("font/woff2");
    expect(contentTypeFor("/x/unknown.thing")).toBe("application/octet-stream");
  });

  it("uses immutable caching only for hashed assets", () => {
    expect(cacheControlFor("/assets/app.js")).toBe("public, max-age=31536000, immutable");
    expect(cacheControlFor("/index.html")).toBe("no-cache");
    expect(cacheControlFor("/robots.txt")).toBe("no-cache");
  });

  it("rejects relative paths, malformed encoding, and requires index.html", () => {
    const site = new StaticSite(root);

    expect(site.lookup("assets/app-abc123.js")).toEqual({ kind: "invalid" });
    expect(site.lookup("/%E0%A4%A")).toEqual({ kind: "invalid" });
    expect(isApiPath("/%76%31/games")).toBe(true);
    expect(isApiPath("/assets/%76%31.js")).toBe(false);

    const missing = join(parent, "empty");
    mkdirSync(missing);
    expect(() => new StaticSite(missing)).toThrow();
  });

  it("rejects an index.html symlink that leaves the client directory", () => {
    const outside = join(parent, "outside-index.html");
    writeFileSync(outside, "outside index");
    const symlinked = join(parent, "symlinked-client");
    mkdirSync(symlinked);
    symlinkSync(outside, join(symlinked, "index.html"));

    expect(() => new StaticSite(symlinked)).toThrow(/index\.html.*inside/);
  });
});
