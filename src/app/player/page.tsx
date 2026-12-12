// Sends players to their game if this device already joined one, otherwise to
// the join page. Keeps old /player?joinCode=... links working.
import { redirect } from "next/navigation";
import { getPlayerSession } from "@/lib/player-session";

export default async function PlayerPage({
  searchParams,
}: {
  searchParams: Promise<{ joinCode?: string | string[] }>;
}) {
  const session = await getPlayerSession();

  if (session) {
    redirect(`/player/games/${session.gameId}`);
  }

  const { joinCode } = await searchParams;
  const code =
    typeof joinCode === "string" ? joinCode.trim().toUpperCase() : "";

  redirect(code ? `/?code=${encodeURIComponent(code)}` : "/");
}
