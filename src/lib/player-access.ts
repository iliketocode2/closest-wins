// Looks up a team membership; used by the Playwright authorization probe.
import { prisma } from "@/lib/prisma";

export async function findPlayerMembership(gameId: string, userId: string) {
  const membership = await prisma.teamMembership.findUnique({
    where: {
      gameId_userId: {
        gameId,
        userId,
      },
    },
    select: {
      gameId: true,
      teamId: true,
      team: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!membership) {
    throw new Error("You are not part of this game.");
  }

  return membership;
}
