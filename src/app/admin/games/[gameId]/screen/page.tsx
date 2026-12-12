// Renders a read-only, full-screen projector view of the live game for the room.
// The correct answer is only rendered once a round is revealed.
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/live/auto-refresh";
import { requireRole } from "@/lib/auth-guards";
import { getQuestionWinners, getScoreboard } from "@/lib/gameplay";
import { prisma } from "@/lib/prisma";

export default async function ProjectorScreenPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  const session = await requireRole("ADMIN");

  if (!session.databaseUserId) {
    notFound();
  }

  const game = await prisma.game.findFirst({
    where: { id: gameId, createdById: session.databaseUserId },
    select: {
      title: true,
      joinCode: true,
      teams: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          _count: { select: { memberships: true } },
        },
      },
      questions: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          order: true,
          prompt: true,
          correctAnswer: true,
          explanation: true,
          status: true,
          guesses: {
            select: { value: true, team: { select: { id: true, name: true } } },
          },
        },
      },
    },
  });

  if (!game) {
    notFound();
  }

  const activeTeams = game.teams.filter((team) => team._count.memberships > 0);
  const revealed = game.questions.filter((q) => q.status === "REVEALED");
  const current =
    game.questions.find((q) => q.status === "OPEN") ??
    game.questions.find((q) => q.status === "CLOSED") ??
    revealed.at(-1) ??
    null;
  const standings = getScoreboard(activeTeams, revealed).slice(0, 10);
  const host = (await headers()).get("host") ?? "";

  return (
    <main className="flex min-h-screen flex-col bg-stone-950 p-10 text-white">
      <AutoRefresh intervalMs={3000} pauseWhileTyping={false} />

      <header className="flex items-center justify-between text-2xl text-stone-400">
        <span>{game.title}</span>
        <span>
          Code{" "}
          <span className="font-mono font-bold text-white">
            {game.joinCode}
          </span>
        </span>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
        {!current ? (
          <>
            <p className="text-4xl text-stone-400">
              Join at {host}/join/{game.joinCode}
            </p>
            <p className="font-mono text-[10rem] leading-none font-bold tracking-widest">
              {game.joinCode}
            </p>
            <p className="max-w-5xl text-3xl text-stone-300">
              {activeTeams.length === 0
                ? "Waiting for teams…"
                : activeTeams.map((team) => team.name).join(" · ")}
            </p>
          </>
        ) : (
          <>
            <p className="text-3xl font-semibold tracking-[0.3em] text-amber-400 uppercase">
              Round {current.order}
            </p>
            <h1 className="max-w-6xl text-6xl leading-tight font-bold">
              {current.prompt}
            </h1>

            {current.status === "OPEN" ? (
              <>
                <p className="text-5xl">
                  {current.guesses.length} of {activeTeams.length} teams locked
                  in
                </p>
                <p className="max-w-5xl text-3xl">
                  {activeTeams.map((team) => {
                    const done = current.guesses.some(
                      (g) => g.team.id === team.id
                    );
                    return (
                      <span
                        key={team.id}
                        className={`mx-3 inline-block ${done ? "text-emerald-400" : "text-stone-500"}`}
                      >
                        {done ? "✓ " : ""}
                        {team.name}
                      </span>
                    );
                  })}
                </p>
              </>
            ) : null}

            {current.status === "CLOSED" ? (
              <p className="text-5xl text-stone-300">
                Guesses locked. Answer coming up…
              </p>
            ) : null}

            {current.status === "REVEALED" ? (
              <RevealedResult
                answer={current.correctAnswer}
                explanation={current.explanation}
                winners={getQuestionWinners(current)}
                standings={standings}
              />
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}

function RevealedResult({
  answer,
  explanation,
  winners,
  standings,
}: {
  answer: number;
  explanation: string | null;
  winners: { value: number; team: { id: string; name: string } }[];
  standings: { id: string; name: string; score: number }[];
}) {
  return (
    <>
      <p className="text-9xl font-bold text-emerald-400">
        {answer.toLocaleString()}
      </p>
      {explanation ? (
        <p className="max-w-5xl text-3xl text-stone-300">{explanation}</p>
      ) : null}
      <p className="text-4xl">
        {winners.length === 0
          ? "No guesses this round"
          : `🏆 ${winners
              .map((w) => `${w.team.name} (${w.value.toLocaleString()})`)
              .join(", ")}`}
      </p>
      <ol className="mt-4 grid grid-cols-2 gap-x-16 gap-y-2 text-3xl">
        {standings.map((team, index) => (
          <li key={team.id} className="flex justify-between gap-8">
            <span>
              {index + 1}. {team.name}
            </span>
            <span className="font-bold">{team.score}</span>
          </li>
        ))}
      </ol>
    </>
  );
}
