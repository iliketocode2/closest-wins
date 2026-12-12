// Handles test-only authorization probes used by the Playwright suite.
import { NextResponse } from "next/server";
import { findOwnedGame, findOwnedQuestion } from "@/lib/admin-access";
import { getOptionalSession } from "@/lib/auth-guards";
import { findPlayerMembership } from "@/lib/player-access";
import { getPlayerSession } from "@/lib/player-session";
import { isE2ETestModeEnabled } from "@/lib/test-mode";

function notFoundResponse() {
  return NextResponse.json({ error: "Not found." }, { status: 404 });
}

export async function POST(request: Request) {
  if (!isE2ETestModeEnabled()) {
    return notFoundResponse();
  }

  const body = (await request.json()) as
    | { intent: "admin-game"; gameId: string }
    | { intent: "admin-question"; questionId: string }
    | { intent: "player-membership"; gameId: string };

  // Players have no account; they are identified by the signed team cookie.
  if (body.intent === "player-membership") {
    const playerSession = await getPlayerSession();

    if (!playerSession) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    try {
      await findPlayerMembership(body.gameId, playerSession.userId);
      return NextResponse.json({ ok: true });
    } catch {
      return notFoundResponse();
    }
  }

  const session = await getOptionalSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    switch (body.intent) {
      case "admin-game": {
        if (session.role !== "ADMIN" || !session.databaseUserId) {
          return NextResponse.json({ error: "Forbidden." }, { status: 403 });
        }

        await findOwnedGame(body.gameId, session.databaseUserId);
        return NextResponse.json({ ok: true });
      }
      case "admin-question": {
        if (session.role !== "ADMIN" || !session.databaseUserId) {
          return NextResponse.json({ error: "Forbidden." }, { status: 403 });
        }

        await findOwnedQuestion(body.questionId, session.databaseUserId);
        return NextResponse.json({ ok: true });
      }
      default:
        return NextResponse.json({ error: "Bad request." }, { status: 400 });
    }
  } catch {
    return notFoundResponse();
  }
}
