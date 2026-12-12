import { expect, test } from "@playwright/test";
import {
  createHostTestAccount,
  signInFromPage,
  signInWithSession,
  signOut,
} from "./helpers/auth";
import { joinAsTeam } from "./helpers/join";
import {
  createGameForAdmin,
  createPresetTeamForGame,
  ensureUser,
  prisma,
} from "./helpers/db";

test("signed-out visitors get the join page, and only admin pages need sign-in", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Join the game" })
  ).toBeVisible();

  await page.getByRole("link", { name: "Host login" }).click();
  await page.waitForURL("/sign-in");

  // Player routes never ask for an account; without a team they go to "/".
  await page.goto("/player");
  await page.waitForURL("/");
});

test("demo admin sign-in lands in the admin dashboard and dashboard stays role-aware", async ({
  page,
}) => {
  await ensureUser({
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });

  await signInFromPage(page);

  await expect(page.getByRole("heading", { name: "Admin page" })).toBeVisible();

  await page.goto("/dashboard");
  await page.waitForURL("/admin");
});

test("test sign-up creates a host account", async ({ page }) => {
  const email = `empty-admin+${Date.now()}@closestwins.com`;
  const name = "E2E New Host";

  await createHostTestAccount(page, { email, name });

  const createdUser = await prisma.user.findUnique({
    where: { email },
    select: { email: true, role: true, name: true },
  });

  expect(createdUser).toMatchObject({ email, role: "ADMIN", name });
});

test("sign-out removes access to admin routes", async ({ page }) => {
  await ensureUser({
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });

  await signInWithSession(page, {
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });

  await signOut(page);

  await page.goto("/admin");
  await page.waitForURL("/sign-in");
});

test("a joined device stays on its team across reloads and can switch teams", async ({
  page,
}) => {
  await ensureUser({
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });
  const game = await createGameForAdmin({
    adminEmail: "admin@closestwins.com",
    title: `Preset team game ${Date.now()}`,
  });
  await createPresetTeamForGame({ gameId: game.id, teamName: "Alpha Team" });
  await createPresetTeamForGame({ gameId: game.id, teamName: "Beta Team" });

  await joinAsTeam(page, game.joinCode, "Alpha Team");
  await expect(page.getByText("Playing as Alpha Team.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Playing as Alpha Team.")).toBeVisible();

  // The home page offers to continue, and /player sends the device back in.
  await page.goto("/");
  await expect(page.getByText("You're playing")).toBeVisible();
  await page.goto("/player");
  await page.waitForURL(`/player/games/${game.id}`);

  await page.getByRole("button", { name: "Switch team" }).click();
  await page.waitForURL(`/?code=${game.joinCode}`);
  await expect(page.getByText("You're playing")).toHaveCount(0);

  await joinAsTeam(page, game.joinCode, "Beta Team");
  await expect(page.getByText("Playing as Beta Team.")).toBeVisible();
});

test("a tampered team cookie is rejected", async ({ page }) => {
  await ensureUser({
    email: "admin@closestwins.com",
    name: "Closest Wins Admin",
    role: "ADMIN",
  });
  const game = await createGameForAdmin({
    adminEmail: "admin@closestwins.com",
    title: `Preset team game ${Date.now()}`,
  });
  await createPresetTeamForGame({ gameId: game.id, teamName: "Alpha Team" });
  await joinAsTeam(page, game.joinCode, "Alpha Team");

  const [cookie] = await page
    .context()
    .cookies()
    .then((cookies) => cookies.filter((c) => c.name === "cw_player"));
  expect(cookie).toBeDefined();

  // Flip the payload but keep the old signature.
  const [body, signature] = cookie.value.split(".");
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  const forged = Buffer.from(
    JSON.stringify({ ...payload, tid: "someone-elses-team" })
  ).toString("base64url");
  await page
    .context()
    .addCookies([{ ...cookie, value: `${forged}.${signature}` }]);

  await page.goto(`/player/games/${game.id}`);
  await page.waitForURL("/");
});
