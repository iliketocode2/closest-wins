"use client";

// Renders the player form for joining one of the host's preset teams.

import { useActionState } from "react";
import { joinTeam } from "@/app/player/actions";
import { SubmitButton } from "@/components/admin/submit-button";
import {
  PlayerFieldErrors,
  PlayerFormMessage,
} from "@/components/player/form-feedback";
import { initialPlayerActionState } from "@/lib/player-validation";

export function CreateTeamForm({
  joinCode,
  gameTitle,
  gameCompleted = false,
  presetTeams,
}: {
  joinCode: string;
  gameTitle: string;
  gameCompleted?: boolean;
  presetTeams: Array<{
    id: string;
    name: string;
    memberCount: number;
  }>;
}) {
  const [state, formAction] = useActionState(
    joinTeam,
    initialPlayerActionState
  );
  const canJoin = !gameCompleted && presetTeams.length > 0;

  return (
    <form
      action={formAction}
      className="space-y-5 rounded-[1.75rem] border border-stone-900/10 bg-white p-5 shadow-[0_18px_60px_rgba(120,53,15,0.08)] sm:p-6"
    >
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
        <p className="text-xs font-semibold tracking-[0.16em] text-emerald-700 uppercase">
          Game found
        </p>
        <p className="mt-2 text-lg font-semibold break-words text-stone-950">
          {gameTitle}
        </p>
        <p className="mt-1 font-mono text-sm tracking-[0.2em] break-all text-stone-700">
          {joinCode}
        </p>
        <input type="hidden" name="joinCode" value={joinCode} />
      </div>

      {canJoin ? (
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold tracking-[0.12em] text-stone-700 uppercase">
            Available teams
          </legend>
          <div className="grid gap-2">
            {presetTeams.map((team) => (
              <label
                key={team.id}
                className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-stone-300 bg-white px-4 py-3 text-base has-[:checked]:border-stone-950 has-[:checked]:bg-stone-950 has-[:checked]:text-white"
              >
                <span className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="teamId"
                    value={team.id}
                    required
                    className="size-4 accent-stone-950"
                  />
                  <span className="font-semibold break-words">{team.name}</span>
                </span>
                {team.memberCount > 0 ? (
                  <span className="text-xs font-semibold tracking-[0.12em] uppercase opacity-70">
                    Joined
                  </span>
                ) : null}
              </label>
            ))}
          </div>
          <PlayerFieldErrors state={state} field="teamId" />
        </fieldset>
      ) : (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 px-4 py-3 text-sm leading-7 text-stone-600">
          {gameCompleted
            ? "This game has already ended."
            : "The host has not added any teams yet. Ask them to add team names before you join."}
        </div>
      )}

      <PlayerFormMessage state={state} />

      <SubmitButton
        pendingLabel="Joining team..."
        disabled={!canJoin}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-stone-950 px-5 py-3 text-base font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
        style={{ color: "#fff" }}
      >
        Join team
      </SubmitButton>
    </form>
  );
}
