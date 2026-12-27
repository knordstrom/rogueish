import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  applyKeyOverrides,
  clearKeymap,
  keymapToOverrides,
  loadKeymap,
  saveKeymap,
} from "../platform/keyBindings";
import { DEFAULT_KEYMAP } from "./keymap";
import type { Keymap } from "./keymap";

export type KeymapContextValue = {
  keymap: Keymap;
  /** Returns false when the change applied in memory but could not be persisted. */
  replaceKeymap: (keymap: Keymap) => boolean;
  /** Returns false when the defaults applied in memory but saved bindings could not be cleared. */
  resetKeymap: () => boolean;
};

const defaultKeymapContext: KeymapContextValue = {
  keymap: DEFAULT_KEYMAP,
  replaceKeymap: () => true,
  resetKeymap: () => true,
};

/**
 * The active keymap is shared so every shortcut label updates as soon as a
 * binding changes. The default context keeps standalone component tests on the
 * ADOM defaults without each test needing a provider.
 */
export const KeymapContext = createContext<KeymapContextValue>(defaultKeymapContext);

export function useKeymap(): KeymapContextValue {
  return useContext(KeymapContext);
}

/**
 * Holds this browser's key bindings. Changes apply in memory immediately and are
 * saved as validated local overrides; a full or unavailable localStorage only
 * affects persistence, not the current session.
 */
export function useKeymapState(): KeymapContextValue {
  const [keymap, setKeymap] = useState<Keymap>(() => loadKeymap());

  const replaceKeymap = useCallback((next: Keymap) => {
    const valid = applyKeyOverrides(keymapToOverrides(next));
    setKeymap(valid);
    return saveKeymap(valid);
  }, []);

  const resetKeymap = useCallback(() => {
    setKeymap(applyKeyOverrides({}));
    return clearKeymap();
  }, []);

  return useMemo(
    () => ({ keymap, replaceKeymap, resetKeymap }),
    [keymap, replaceKeymap, resetKeymap],
  );
}

type KeymapProviderProps = {
  value: KeymapContextValue;
  children: ReactNode;
};

export function KeymapProvider({ value, children }: KeymapProviderProps) {
  return <KeymapContext.Provider value={value}>{children}</KeymapContext.Provider>;
}
