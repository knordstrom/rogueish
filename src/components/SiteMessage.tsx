import { describeStandingSite } from "../engine/site";
import type { GameState } from "../engine/game";
import { LOOK_KICKER, lookMessage } from "../ui/look";
import type { LookMode } from "../ui/look";
import { useKeymap } from "../ui/keymapContext";

type SiteMessageProps = {
  game: GameState;
  lookMode?: LookMode;
};

export function SiteMessage({ game, lookMode = null }: SiteMessageProps) {
  const { keymap } = useKeymap();
  const kicker = lookMode === null ? "Here" : LOOK_KICKER;
  const body = lookMode === null ? describeStandingSite(game) : lookMessage(game, lookMode, keymap);

  return (
    <p className="site-message" role="status" aria-live="polite" data-testid="site-message">
      <span className="site-message-kicker" aria-hidden="true">
        {kicker}
      </span>{" "}
      <span>{body}</span>
    </p>
  );
}
