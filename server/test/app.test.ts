import { afterEach, describe, expect, it } from "vitest";
import { APP_NAME, APP_VERSION } from "@rogueish/shared";
import { buildApp } from "../src/app.js";

const app = buildApp();

afterEach(async () => {
  await app.close();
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
