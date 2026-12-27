import { describeStandingSite } from "../engine/site";
import type { GameState } from "../engine/game";

type SiteMessageProps = {
  game: GameState;
};

export function SiteMessage({ game }: SiteMessageProps) {
  return (
    <p className="site-message" role="status" aria-live="polite" data-testid="site-message">
      <span className="site-message-kicker" aria-hidden="true">
        Here
      </span>{" "}
      <span>{describeStandingSite(game)}</span>
    </p>
  );
}
