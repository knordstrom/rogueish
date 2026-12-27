import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import {
  applyDisplayPreferences,
  loadDisplayPreferences,
  prefersReducedMotion,
} from "./platform/displayPreferences";

// Apply the saved display choice before the first React render. index.html has the
// same bootstrap inline so the attributes exist before this module executes.
applyDisplayPreferences(loadDisplayPreferences(), prefersReducedMotion());

const root = document.getElementById("root");

if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
