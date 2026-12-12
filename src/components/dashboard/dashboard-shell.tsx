// Renders the shared dashboard layout used across admin and player pages.
import type { ReactNode } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { leaveGame } from "@/app/player/actions";
import { isE2ETestModeEnabled } from "@/lib/test-mode";

type DashboardShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  userName?: string;
  roleLabel?: string;
  // Set on player pages: players have no account, only a team.
  playerTeamName?: string;
  highlights: string[];
  sidebarTitle?: string;
  sidebarContent?: ReactNode;
  homeHref?: string;
  homeLabel?: string;
  children?: ReactNode;
};

export function DashboardShell({
  eyebrow,
  title,
  description,
  userName,
  roleLabel,
  playerTeamName,
  highlights,
  sidebarTitle = "Overview",
  sidebarContent,
  homeHref,
  homeLabel,
  children,
}: DashboardShellProps) {
  const showTestSignOut = isE2ETestModeEnabled();

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,_#fff8eb_0%,_#fff1d6_100%)] px-4 py-6 text-stone-950 sm:px-6 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-6xl flex-col gap-6 sm:min-h-[calc(100vh-6rem)] sm:gap-10">
        <header className="flex flex-col gap-4 rounded-[1.75rem] border border-stone-900/10 bg-white/60 px-4 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:rounded-full sm:px-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-[0.28em] text-stone-500 uppercase">
              {eyebrow}
            </p>
            <p className="mt-1 text-sm break-words text-stone-700">
              {playerTeamName
                ? `Playing as ${playerTeamName}.`
                : `Signed in as ${userName} (${roleLabel}).`}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
            {homeHref && homeLabel ? (
              <Link
                href={homeHref}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-stone-900/10 bg-white px-4 py-2 text-sm font-semibold text-stone-900 transition hover:bg-stone-100 sm:w-auto"
              >
                {homeLabel}
              </Link>
            ) : null}
            <div className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-stone-900/10 bg-white px-3 py-2 sm:w-auto">
              {playerTeamName ? (
                <form action={leaveGame}>
                  <button
                    type="submit"
                    className="min-h-9 rounded-full border border-stone-200 bg-white px-3 py-1 text-sm font-semibold text-stone-900 transition hover:bg-stone-100"
                  >
                    Switch team
                  </button>
                </form>
              ) : showTestSignOut ? (
                <form action="/api/test/session" method="post">
                  <input type="hidden" name="intent" value="sign-out" />
                  <button
                    type="submit"
                    className="min-h-9 rounded-full border border-stone-200 bg-white px-3 py-1 text-sm font-semibold text-stone-900 transition hover:bg-stone-100"
                  >
                    Sign out
                  </button>
                </form>
              ) : (
                <UserButton />
              )}
            </div>
          </div>
        </header>

        <section className="grid flex-1 gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:gap-8">
          <div className="min-w-0 space-y-6 rounded-[2rem] border border-stone-900/10 bg-white/80 p-5 shadow-[0_24px_80px_rgba(120,53,15,0.12)] backdrop-blur sm:p-8">
            <div className="space-y-4">
              <h1 className="text-3xl font-semibold tracking-[-0.04em] break-words text-stone-950 sm:text-5xl">
                {title}
              </h1>
              <p className="max-w-2xl text-base leading-8 text-stone-700">
                {description}
              </p>
            </div>
            {children}
          </div>

          <aside className="min-w-0 rounded-[2rem] border border-stone-900/10 bg-stone-50/90 p-5 shadow-[0_24px_80px_rgba(120,53,15,0.08)] sm:p-8">
            <p className="text-sm font-semibold tracking-[0.24em] text-stone-500 uppercase">
              {sidebarTitle}
            </p>
            {sidebarContent ? (
              <div className="mt-6">{sidebarContent}</div>
            ) : (
              <ul className="mt-6 space-y-4 text-sm leading-7 text-stone-700">
                {highlights.map((highlight) => (
                  <li
                    key={highlight}
                    className="rounded-2xl border border-stone-900/10 bg-white px-4 py-3"
                  >
                    {highlight}
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </section>
      </div>
    </main>
  );
}
