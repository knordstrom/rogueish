import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { APP_NAME, APP_VERSION } from "@rogueish/shared";
import { buildApp } from "../src/app.js";

const directory = mkdtempSync(join(tmpdir(), "rogueish-health-"));
const app = buildApp({ dbPath: join(directory, "health.sqlite") });

afterEach(async () => {
  await app.close();
  rmSync(directory, { recursive: true, force: true });
});

describe("server scaffold", () => {
  it("reports health with the shared identity", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      name: APP_NAME,
      version: APP_VERSION,
    });
  });
});
