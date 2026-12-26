import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiTarget = process.env.ROGUEISH_API_URL ?? "http://127.0.0.1:3000";
const proxy = {
  "/v1": {
    target: apiTarget,
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});
