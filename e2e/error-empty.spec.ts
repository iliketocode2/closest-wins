import { expect, test } from "@playwright/test";
import { signInWithSession } from "./helpers/auth";
import { joinAsTeam } from "./helpers/join";
import {
  addQuestionsToGame,
  createGameForAdmin,
  createPresetTeamForGame,
  ensureUser,
  prisma,
} from "./helpers/db";

test("admin empty states and validation errors are visible where the admin works", async ({
  page,
}) => {
  const adminEmail = `empty-admin+${Date.now()}@closestwins.com`;

  await ensureUser({
    email: adminEmail,
    name: "Empty Admin",
    role: "ADMIN",
  });

  await signInWithSession(page, {
    email: adminEmail,
    name: "Empty Admin",
    role: "ADMIN",
  });

  await page.goto("/admin");
  await expect(
    page.getByText("No games yet. Create one to begin the admin game flow.")
  ).toBeVisible();

  await page.getByRole("button", { name: "Create game" }).click();
  await expect(page.getByText("Game title is required.")).toBeVisible();

  const emptyGame = await createGameForAdmin({
    adminEmail,
    title: `Empty admin game ${Date.now()}`,
  });

  await page.goto(`/admin/games/${emptyGame.id}`);
  await expect(page.getByText("This game has no questions yet.")).toBeVisible();

  await page.getByRole("button", { name: "Add question" }).click();
  await expect(page.getByText("Question prompt is required.")).toBeVisible();
  await expect(
    page.getByText("A correct numerical answer is required.")
  ).toBeVisible();
});

test("join page shows invalid codes, missing teams, and requires a team choice", async ({
  page,
}) => {
  await ensureUser({
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });

  await page.goto("/?code=BAD000");
  await expect(page.getByText("No game matched BAD000.")).toBeVisible();

  const game = await createGameForAdmin({
    adminEmail: "admin@closestwins.com",
    title: `Preset team game ${Date.now()}`,
  });

  await page.goto(`/join/${game.joinCode}`);
  await expect(
    page.getByText(
      "The host has not added any teams yet. Ask them to add team names before you join."
    )
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Join team" })).toBeDisabled();

  await createPresetTeamForGame({ gameId: game.id, teamName: "Shared Team" });

  await page.goto(`/join/${game.joinCode}`);
  // No team picked yet: the browser blocks the submit and we stay put.
  await page.getByRole("button", { name: "Join team" }).click();
  await expect(page).toHaveURL(`/?code=${game.joinCode}`);

  await page.getByRole("radio", { name: "Shared Team" }).check();
  await page.getByRole("button", { name: "Join team" }).click();
  await page.waitForURL(new RegExp(`/player/games/${game.id}`));
});

test("player pages show waiting, duplicate-guess, and round-closed error states", async ({
  browser,
}) => {
  // Four browser contexts (admin + three devices); needs more than 30s on a
  // busy CI runner.
  test.setTimeout(60_000);

  await ensureUser({
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });

  const game = await createGameForAdmin({
    adminEmail: "admin@closestwins.com",
    title: `Player error states ${Date.now()}`,
  });
  await addQuestionsToGame(game.id, [
    {
      prompt: "How many planets are in the solar system?",
      correctAnswer: 8,
      explanation: "There are eight recognized planets.",
    },
  ]);
  await createPresetTeamForGame({ gameId: game.id, teamName: "Alpha Team" });
  await createPresetTeamForGame({ gameId: game.id, teamName: "Beta Team" });

  const adminContext = await browser.newContext();
  const captainContext = await browser.newContext();
  const teammateContext = await browser.newContext();
  const lateContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const captainPage = await captainContext.newPage();
  const teammatePage = await teammateContext.newPage();
  const latePage = await lateContext.newPage();

  await signInWithSession(adminPage, {
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });

  // Two phones on the same team share it; a third phone joins another team.
  await joinAsTeam(captainPage, game.joinCode, "Alpha Team");
  await joinAsTeam(teammatePage, game.joinCode, "Alpha Team");
  await joinAsTeam(latePage, game.joinCode, "Beta Team");

  await expect(
    captainPage.getByRole("heading", { name: "Waiting for the next round" })
  ).toBeVisible();

  await adminPage.goto(`/admin/games/${game.id}`);
  await adminPage
    .locator("article")
    .filter({ hasText: "Question 1" })
    .getByRole("button", { name: "Open round" })
    .click();

  await captainPage.reload();
  await teammatePage.reload();
  await latePage.reload();

  // Typing into a field pauses auto-refresh, so fill before the other
  // device acts and the form can't be swapped out mid-test.
  await teammatePage.getByLabel("Team guess").fill("9");
  await latePage.getByLabel("Team guess").fill("10");

  await captainPage.getByLabel("Team guess").fill("7");
  await captainPage.getByRole("button", { name: "Submit guess" }).click();
  await expect(
    captainPage.getByText("Submitted 7 for Alpha Team in round 1.")
  ).toBeVisible();

  await teammatePage.getByRole("button", { name: "Submit guess" }).click();
  await expect(
    teammatePage.getByText("Your team already submitted 7 for this round.")
  ).toBeVisible();

  await adminPage
    .locator("article")
    .filter({ hasText: "Question 1" })
    .getByRole("button", { name: "Close round" })
    .click();
  await expect
    .poll(async () => {
      const question = await prisma.question.findFirstOrThrow({
        where: { gameId: game.id },
        select: { status: true },
      });
      return question.status;
    })
    .toBe("CLOSED");

  await latePage.getByRole("button", { name: "Submit guess" }).click();
  await expect(
    latePage.getByText("That round is no longer accepting guesses.")
  ).toBeVisible();

  await adminContext.close();
  await captainContext.close();
  await teammateContext.close();
  await lateContext.close();
});
