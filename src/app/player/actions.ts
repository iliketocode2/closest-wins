"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  clearPlayerSessionCookie,
  ensureTeamMembership,
  ensureTeamUser,
  getPlayerSession,
  requirePlayerSession,
  setPlayerSessionCookie,
} from "@/lib/player-session";
import { prisma } from "@/lib/prisma";
import {
  initialPlayerActionState,
  type PlayerActionState,
  validateCreateTeamInput,
  validateGuessInput,
} from "@/lib/player-validation";

function hasFieldErrors(fieldErrors: Record<string, string[]>) {
  return Object.keys(fieldErrors).length > 0;
}

// True when a concurrent request already inserted the same unique row.
function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function buildErrorState(
  message: string,
  fieldErrors?: Record<string, string[]>
): PlayerActionState {
  return {
    status: "error",
    message,
    fieldErrors,
  };
}

export async function joinTeam(
  previousState: PlayerActionState = initialPlayerActionState,
  formData: FormData
): Promise<PlayerActionState> {
  void previousState;
  const { joinCode, teamId, fieldErrors } = validateCreateTeamInput(formData);

  if (hasFieldErrors(fieldErrors)) {
    return buildErrorState(
      "Please fix the team details and try again.",
      fieldErrors
    );
  }

  const game = await prisma.game.findUnique({
    where: {
      joinCode,
    },
    select: {
      id: true,
      status: true,
      teams: {
        where: {
          id: teamId,
        },
        select: {
          id: true,
          name: true,
        },
        take: 1,
      },
    },
  });

  if (!game) {
    return buildErrorState("We couldn't find a game with that join code.", {
      joinCode: ["Check the code and try again."],
    });
  }

  if (game.status === "COMPLETED") {
    return buildErrorState("This game has already ended.");
  }

  const selectedTeam = game.teams[0];

  if (!selectedTeam) {
    return buildErrorState("Choose one of the teams for this game.", {
      teamId: ["Pick a team before joining."],
    });
  }

  // Every device on a team acts as the team's shared user, so a second phone
  // joining the same team simply reuses the existing membership.
  const teamUser = await ensureTeamUser(selectedTeam);
  await ensureTeamMembership({
    gameId: game.id,
    teamId: selectedTeam.id,
    userId: teamUser.id,
  });
  await setPlayerSessionCookie({
    userId: teamUser.id,
    gameId: game.id,
    teamId: selectedTeam.id,
  });

  revalidatePath("/");
  revalidatePath(`/player/lobby/${game.id}`);
  revalidatePath(`/admin/games/${game.id}`);
  redirect(`/player/games/${game.id}`);
}

// Forgets this device's team so it can join a different team or game.
export async function leaveGame() {
  const session = await getPlayerSession();
  await clearPlayerSessionCookie();
  redirect(session ? `/?code=${session.game.joinCode}` : "/");
}

export async function submitGuess(
  gameId: string,
  questionId: string,
  previousState: PlayerActionState = initialPlayerActionState,
  formData: FormData
): Promise<PlayerActionState> {
  void previousState;
  const { guess, fieldErrors } = validateGuessInput(formData);

  if (hasFieldErrors(fieldErrors)) {
    return buildErrorState(
      "Enter a valid numerical guess to submit.",
      fieldErrors
    );
  }

  // The team always comes from the verified cookie, never from the form.
  const session = await requirePlayerSession(gameId);

  const question = await prisma.question.findFirst({
    where: {
      id: questionId,
      gameId,
      status: "OPEN",
    },
    select: {
      id: true,
      order: true,
    },
  });

  if (!question) {
    return buildErrorState("That round is no longer accepting guesses.");
  }

  const existingGuess = await prisma.guess.findUnique({
    where: {
      questionId_teamId: {
        questionId: question.id,
        teamId: session.teamId,
      },
    },
    select: {
      value: true,
    },
  });

  if (existingGuess) {
    return buildErrorState(
      `Your team already submitted ${existingGuess.value} for this round.`,
      {
        guess: ["Each team gets one guess per round."],
      }
    );
  }

  try {
    await prisma.guess.create({
      data: {
        questionId: question.id,
        teamId: session.teamId,
        userId: session.userId,
        value: guess,
      },
    });
  } catch (error) {
    // Two teammates submitting at the same moment both pass the check above.
    if (isUniqueViolation(error)) {
      return buildErrorState(
        "Your team already submitted a guess for this round.",
        {
          guess: ["Each team gets one guess per round."],
        }
      );
    }

    throw error;
  }

  revalidatePath(`/player/games/${gameId}`);
  revalidatePath(`/player/lobby/${gameId}`);

  return {
    status: "success",
    message: `Submitted ${guess} for ${session.teamName} in round ${question.order}.`,
  };
}
