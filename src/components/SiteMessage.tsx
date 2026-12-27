import { describeStandingSite } from "../engine/site";
import type { GameState } from "../engine/game";
import { LOOK_KICKER, lookMessage } from "../ui/look";
import type { LookMode } from "../ui/look";

type SiteMessageProps = {
  game: GameState;
  lookMode?: LookMode;
};

export function SiteMessage({ game, lookMode = null }: SiteMessageProps) {
  const kicker = lookMode === null ? "Here" : LOOK_KICKER;
  const body = lookMode === null ? describeStandingSite(game) : lookMessage(game, lookMode);

  return (
    <p className="site-message" role="status" aria-live="polite" data-testid="site-message">
      <span className="site-message-kicker" aria-hidden="true">
        {kicker}
      </span>{" "}
      <span>{body}</span>
    </p>
  );
}
