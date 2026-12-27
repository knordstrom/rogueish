import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // Canvas drawing is a thin browser adapter; the display grid and camera math are tested directly.
      exclude: ["src/main.tsx", "src/vite-env.d.ts", "src/ui/GameCanvas.tsx"],
      thresholds: {
        branches: 85.01,
        functions: 85.01,
        lines: 85.01,
        statements: 85.01,
      },
    },
  },
});
