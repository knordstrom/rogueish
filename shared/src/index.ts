export const APP_NAME = "rogueish";
export const APP_VERSION = "0.0.0";

export interface HealthResponse {
  ok: true;
  name: string;
  version: string;
}

export * from "./save.js";

export * from "./api.js";
