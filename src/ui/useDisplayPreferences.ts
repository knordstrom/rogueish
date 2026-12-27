import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  applyDisplayPreferences,
  loadDisplayPreferences,
  prefersReducedMotion,
  reducedMotionMediaQuery,
  resolveReducedMotion,
  saveDisplayPreferences,
} from "../platform/displayPreferences";
import type {
  DisplayPreferences,
  MotionPreference,
  TextSizePreference,
} from "../platform/displayPreferences";

export function useDisplayPreferences() {
  const [preferences, setPreferences] = useState<DisplayPreferences>(loadDisplayPreferences);
  const [systemPrefersReducedMotion, setSystemPrefersReducedMotion] =
    useState<boolean>(prefersReducedMotion);
  const savedPreferences = useRef(preferences);

  useEffect(() => {
    const query = reducedMotionMediaQuery();

    if (!query) {
      return;
    }

    const handleChange = () => setSystemPrefersReducedMotion(query.matches);

    handleChange();
    query.addEventListener("change", handleChange);

    return () => query.removeEventListener("change", handleChange);
  }, []);

  // Layout effects run before the browser paints a committed React update, so a
  // preference change takes effect on the same frame it is committed.
  useLayoutEffect(() => {
    applyDisplayPreferences(preferences, systemPrefersReducedMotion);
  }, [preferences, systemPrefersReducedMotion]);

  useEffect(() => {
    if (savedPreferences.current === preferences) {
      return;
    }

    savedPreferences.current = preferences;
    saveDisplayPreferences(preferences);
  }, [preferences]);

  const setTextSize = useCallback((textSize: TextSizePreference) => {
    setPreferences((current) =>
      current.textSize === textSize ? current : { ...current, textSize },
    );
  }, []);

  const setMotion = useCallback((motion: MotionPreference) => {
    setPreferences((current) => (current.motion === motion ? current : { ...current, motion }));
  }, []);

  return {
    preferences,
    reducedMotion: resolveReducedMotion(preferences.motion, systemPrefersReducedMotion),
    systemPrefersReducedMotion,
    setTextSize,
    setMotion,
  };
}
