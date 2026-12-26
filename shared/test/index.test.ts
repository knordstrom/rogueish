import { describe, expect, it } from "vitest";
import { APP_NAME, APP_VERSION } from "../src/index.js";

describe("shared scaffold", () => {
  it("exports the application identity", () => {
    expect(APP_NAME).toBe("rogueish");
    expect(APP_VERSION).toBe("0.0.0");
  });
});
