import Fastify from "fastify";
import { APP_NAME, APP_VERSION } from "@rogueish/shared";
import type { HealthResponse } from "@rogueish/shared";

export function buildApp() {
  const app = Fastify({ logger: false });

  app.get("/health", async (): Promise<HealthResponse> => {
    return { ok: true, name: APP_NAME, version: APP_VERSION };
  });

  return app;
}
