// Renders the public join page: players enter a join code and pick their team.
// Players have no accounts; only hosts sign in (via the "Host login" link).
import Link from "next/link";
import { leaveGame } from "@/app/player/actions";
import { CreateTeamForm } from "@/components/player/create-team-form";
import { JoinCodeForm } from "@/components/player/join-code-form";
import { getPlayerSession } from "@/lib/player-session";
import { prisma } from "@/lib/prisma";

function normalizeJoinCode(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    code?: string | string[];
    joinCode?: string | string[];
  }>;
}) {
  const { code, joinCode: legacyJoinCode } = await searchParams;
  const joinCode = normalizeJoinCode(code ?? legacyJoinCode);
  const session = await getPlayerSession();
  const selectedGame =
    joinCode.length === 6
      ? await prisma.game.findUnique({
          where: { joinCode },
          select: {
            title: true,
            joinCode: true,
            status: true,
            teams: {
              orderBy: { createdAt: "asc" },
              select: {
                id: true,
                name: true,
                _count: { select: { memberships: true } },
              },
            },
          },
        })
      : null;

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,_#fff8eb_0%,_#fff1d6_100%)] px-4 py-8 text-stone-950 sm:px-6 sm:py-12">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <header className="space-y-2 text-center">
          <p className="text-xs font-semibold tracking-[0.28em] text-stone-500 uppercase">
            Closest Wins
          </p>
          <h1 className="text-4xl font-semibold tracking-[-0.04em]">
            Join the game
          </h1>
          <p className="text-base leading-7 text-stone-700">
            Enter the code on the screen, then pick your team. No account
            needed.
          </p>
        </header>

        {session ? (
          <section className="rounded-[1.75rem] border border-emerald-200 bg-emerald-50 p-5">
            <p className="text-xs font-semibold tracking-[0.18em] text-emerald-700 uppercase">
              You&apos;re playing
            </p>
            <p className="mt-2 text-xl font-semibold break-words">
              {session.teamName}
            </p>
            <p className="text-sm text-stone-700">in {session.game.title}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href={`/player/games/${session.gameId}`}
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-stone-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-stone-800"
                style={{ color: "#fff" }}
              >
                Continue to game
              </Link>
              <form action={leaveGame}>
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-stone-900/10 bg-white px-5 py-2 text-sm font-semibold text-stone-900 transition hover:bg-stone-100"
                >
                  Switch team
                </button>
              </form>
            </div>
          </section>
        ) : null}

        <JoinCodeForm defaultJoinCode={joinCode} />

        {joinCode ? (
          selectedGame ? (
            <CreateTeamForm
              joinCode={selectedGame.joinCode}
              gameTitle={selectedGame.title}
              gameCompleted={selectedGame.status === "COMPLETED"}
              presetTeams={selectedGame.teams.map((team) => ({
                id: team.id,
                name: team.name,
                memberCount: team._count.memberships,
              }))}
            />
          ) : (
            <div className="rounded-[1.75rem] border border-red-200 bg-red-50 p-5 text-sm leading-7 text-red-700">
              No game matched <span className="font-mono">{joinCode}</span>.
              Double-check the code on the screen and try again.
            </div>
          )
        ) : null}

        <p className="text-center text-sm text-stone-500">
          Running the game?{" "}
          <Link href="/admin" className="font-semibold underline">
            Host login
          </Link>
        </p>
      </div>
    </main>
  );
}
