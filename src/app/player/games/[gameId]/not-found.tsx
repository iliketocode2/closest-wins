// Shows the missing-game state when a player cannot open a game page.
import { RouteStateCard } from "@/components/dashboard/route-state-card";

export default function PlayerGameNotFound() {
  return (
    <RouteStateCard
      eyebrow="Player game not found"
      title="You do not have access to this game page."
      description="This game may not exist anymore, or this device has not joined a team in this game."
      primaryHref="/player"
      primaryLabel="Back to player page"
      secondaryHref="/"
      secondaryLabel="Go to join page"
    />
  );
}
