// Identifies players without accounts: each team shares one hidden "team user",
// and each device remembers its team through an HMAC-signed httpOnly cookie.
import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const PLAYER_SESSION_COOKIE = "cw_player";

const SESSION_VERSION = 1;
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24;
const TEAM_USER_EMAIL_DOMAIN = "teams.closest-wins.invalid";

type PlayerSessionPayload = {
  v: number;
  uid: string;
  gid: string;
  tid: string;
  iat: number;
};

export type PlayerSession = {
  userId: string;
  gameId: string;
  teamId: string;
  teamName: string;
  game: {
    id: string;
    title: string;
    joinCode: string;
    status: string;
  };
};

// Uses PLAYER_SESSION_SECRET when set; otherwise derives a separate key from
// CLERK_SECRET_KEY so no new environment variable is required. Never falls
// back to a constant key, which would let anyone forge a team identity.
function getSigningKey() {
  const dedicated = process.env.PLAYER_SESSION_SECRET;

  if (dedicated) {
    return dedicated;
  }

  const clerkSecret = process.env.CLERK_SECRET_KEY;

  if (!clerkSecret) {
    throw new Error(
      "Set PLAYER_SESSION_SECRET or CLERK_SECRET_KEY to sign player sessions."
    );
  }

  return createHmac("sha256", clerkSecret)
    .update("closest-wins/player-session/v1")
    .digest();
}

function sign(value: string) {
  return createHmac("sha256", getSigningKey())
    .update(value)
    .digest("base64url");
}

export function signPlayerSession(
  payload: Omit<PlayerSessionPayload, "v" | "iat">
) {
  const body = Buffer.from(
    JSON.stringify({
      v: SESSION_VERSION,
      iat: Math.floor(Date.now() / 1000),
      ...payload,
    } satisfies PlayerSessionPayload)
  ).toString("base64url");

  return `${body}.${sign(body)}`;
}

export function verifyPlayerSession(
  token: string | undefined
): PlayerSessionPayload | null {
  if (!token) {
    return null;
  }

  const [body, signature, ...rest] = token.split(".");

  if (!body || !signature || rest.length > 0) {
    return null;
  }

  const expected = Buffer.from(sign(body));
  const received = Buffer.from(signature);

  // timingSafeEqual throws on a length mismatch, so compare lengths first.
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as Partial<PlayerSessionPayload>;
    const ageSeconds = Math.floor(Date.now() / 1000) - Number(payload.iat);

    if (
      payload.v !== SESSION_VERSION ||
      typeof payload.uid !== "string" ||
      typeof payload.gid !== "string" ||
      typeof payload.tid !== "string" ||
      !Number.isFinite(ageSeconds) ||
      ageSeconds < 0 ||
      ageSeconds > SESSION_MAX_AGE_SECONDS
    ) {
      return null;
    }

    return payload as PlayerSessionPayload;
  } catch {
    return null;
  }
}

// Reads and verifies the cookie, then confirms against the database that the
// membership still exists (games and teams can be deleted after a device joined).
// Returns null instead of throwing so pages can send the device back to "/".
export async function getPlayerSession(): Promise<PlayerSession | null> {
  const payload = verifyPlayerSession(
    (await cookies()).get(PLAYER_SESSION_COOKIE)?.value
  );

  if (!payload) {
    return null;
  }

  const membership = await prisma.teamMembership.findUnique({
    where: {
      gameId_userId: {
        gameId: payload.gid,
        userId: payload.uid,
      },
    },
    select: {
      teamId: true,
      team: {
        select: {
          name: true,
        },
      },
      game: {
        select: {
          id: true,
          title: true,
          joinCode: true,
          status: true,
        },
      },
    },
  });

  if (!membership || membership.teamId !== payload.tid) {
    return null;
  }

  return {
    userId: payload.uid,
    gameId: payload.gid,
    teamId: membership.teamId,
    teamName: membership.team.name,
    game: membership.game,
  };
}

// For pages and actions that need a joined device. Pass gameId to also require
// that the device joined this particular game.
export async function requirePlayerSession(gameId?: string) {
  const session = await getPlayerSession();

  if (!session || (gameId && session.gameId !== gameId)) {
    redirect("/");
  }

  return session;
}

function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

// Finds or creates the single hidden user every device on a team acts as.
// Two phones can join the same team at once, so a unique-key race re-reads.
export async function ensureTeamUser(team: { id: string; name: string }) {
  const email = `team-${team.id}@${TEAM_USER_EMAIL_DOMAIN}`;

  try {
    return await prisma.user.upsert({
      where: { email },
      update: { name: team.name },
      create: { email, name: team.name, role: "PLAYER" },
      select: { id: true },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }

    return prisma.user.findUniqueOrThrow({
      where: { email },
      select: { id: true },
    });
  }
}

// Links the team user to the game. Any number of devices may call this; the
// membership row is shared, so an existing row counts as success.
export async function ensureTeamMembership(input: {
  gameId: string;
  teamId: string;
  userId: string;
}) {
  try {
    await prisma.teamMembership.upsert({
      where: {
        gameId_userId: {
          gameId: input.gameId,
          userId: input.userId,
        },
      },
      update: {},
      create: input,
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }
  }
}

// Only callable from Server Actions or Route Handlers (Next.js cookies docs).
export async function setPlayerSessionCookie(input: {
  userId: string;
  gameId: string;
  teamId: string;
}) {
  // Secure cookies are dropped on plain http (e.g. http://localhost in dev),
  // so only require HTTPS when the request actually arrived over HTTPS.
  const headerStore = await headers();
  const secure = headerStore.get("x-forwarded-proto") === "https";

  (await cookies()).set(
    PLAYER_SESSION_COOKIE,
    signPlayerSession({
      uid: input.userId,
      gid: input.gameId,
      tid: input.teamId,
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    }
  );
}

export async function clearPlayerSessionCookie() {
  (await cookies()).delete(PLAYER_SESSION_COOKIE);
}
