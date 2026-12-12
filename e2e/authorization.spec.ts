import { expect, test, type Page } from "@playwright/test";
import { signInWithSession } from "./helpers/auth";
import { joinAsTeam } from "./helpers/join";
import {
  addQuestionsToGame,
  createGameForAdmin,
  createPresetTeamForGame,
  ensureUser,
  prisma,
} from "./helpers/db";

type AuthorizationProbePayload =
  | { intent: "admin-game"; gameId: string }
  | { intent: "admin-question"; questionId: string }
  | { intent: "player-membership"; gameId: string };

async function callAuthorizationProbe(
  page: Page,
  body: AuthorizationProbePayload
) {
  return page.evaluate(async (payload: AuthorizationProbePayload) => {
    const response = await fetch("/api/test/probe", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    return {
      status: response.status,
      json: await response.json(),
    };
  }, body);
}

test("signed-out visitors need sign-in for admin pages; player pages without a team go to the join page", async ({
  page,
}) => {
  await page.goto("/admin");
  await page.waitForURL("/sign-in");

  await page.goto("/player/games/not-a-real-game");
  await page.waitForURL("/");

  await page.goto("/player/lobby/not-a-real-game");
  await page.waitForURL("/");
});

test("a team device cannot open another game's pages or membership", async ({
  page,
}) => {
  await ensureUser({
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });

  const gameOne = await createGameForAdmin({
    adminEmail: "admin@closestwins.com",
    title: `Auth game one ${Date.now()}`,
  });
  const gameTwo = await createGameForAdmin({
    adminEmail: "admin@closestwins.com",
    title: `Auth game two ${Date.now()}`,
  });

  await addQuestionsToGame(gameTwo.id, [
    {
      prompt: "Protected prompt",
      correctAnswer: 12,
      explanation: "Only team members should reach this round.",
    },
  ]);
  await createPresetTeamForGame({ gameId: gameOne.id, teamName: "Alpha Team" });
  await createPresetTeamForGame({ gameId: gameTwo.id, teamName: "Beta Team" });

  await joinAsTeam(page, gameOne.joinCode, "Alpha Team");

  await page.goto(`/player/games/${gameTwo.id}`);
  await page.waitForURL("/");

  await page.goto(`/player/lobby/${gameTwo.id}`);
  await page.waitForURL("/");

  const ownProbe = await callAuthorizationProbe(page, {
    intent: "player-membership",
    gameId: gameOne.id,
  });
  expect(ownProbe.status).toBe(200);

  const foreignProbe = await callAuthorizationProbe(page, {
    intent: "player-membership",
    gameId: gameTwo.id,
  });
  expect(foreignProbe.status).toBe(404);
});

test("admins cannot mutate another admin's game or question set by ID", async ({
  browser,
}) => {
  await ensureUser({
    email: "admin.one@closestwins.com",
    name: "Admin One",
    role: "ADMIN",
  });
  await ensureUser({
    email: "admin.two@closestwins.com",
    name: "Admin Two",
    role: "ADMIN",
  });

  const ownedGame = await createGameForAdmin({
    adminEmail: "admin.two@closestwins.com",
    title: `Foreign admin game ${Date.now()}`,
  });
  await addQuestionsToGame(ownedGame.id, [
    {
      prompt: "Locked down question",
      correctAnswer: 9,
      explanation: "Only the owner should mutate this.",
    },
  ]);

  const foreignQuestion = await prisma.question.findFirstOrThrow({
    where: {
      gameId: ownedGame.id,
    },
    select: {
      id: true,
    },
  });

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();

  await signInWithSession(adminPage, {
    email: "admin.one@closestwins.com",
    name: "Admin One",
    role: "ADMIN",
  });

  await adminPage.goto(`/admin/games/${ownedGame.id}`);
  await expect(
    adminPage.getByText("This game is missing or not yours to manage.")
  ).toBeVisible();

  const foreignGameProbe = await callAuthorizationProbe(adminPage, {
    intent: "admin-game",
    gameId: ownedGame.id,
  });
  expect(foreignGameProbe.status).toBe(404);

  const foreignQuestionProbe = await callAuthorizationProbe(adminPage, {
    intent: "admin-question",
    questionId: foreignQuestion.id,
  });
  expect(foreignQuestionProbe.status).toBe(404);

  await adminContext.close();
});
