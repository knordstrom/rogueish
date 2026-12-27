import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // index.ts and the CLI files are entrypoints: they only bootstrap the tested server and
      // maintenance libraries with process-level arguments, signals, and exit codes.
      exclude: ["src/index.ts", "src/cli/**"],
      thresholds: {
        branches: 85.01,
        functions: 85.01,
        lines: 85.01,
        statements: 85.01,
      },
    },
  },
});
