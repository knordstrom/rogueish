import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { browserApi } from "./api";
import type { RemoteApi } from "./api";
import { RemoteSaveController } from "./RemoteSaveController";

export function useRemoteSave(
  enabled: boolean,
  createSeed: () => number,
  api: RemoteApi = browserApi,
) {
  const createSeedRef = useRef(createSeed);
  createSeedRef.current = createSeed;
  const [controller, setController] = useState(
    () =>
      new RemoteSaveController({
        api,
        createSeed: () => createSeedRef.current(),
      }),
  );
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    // StrictMode replays mount effects in development. A controller is not
    // restartable after stop(), so each effect run owns a fresh one.
    const next = new RemoteSaveController({
      api,
      createSeed: () => createSeedRef.current(),
    });
    setController(next);
    next.start();
    return () => next.stop();
  }, [api, enabled]);

  return { state, controller };
}
