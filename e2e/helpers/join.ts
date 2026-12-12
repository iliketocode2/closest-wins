import { expect, type Page } from "@playwright/test";

// Joins a game the way a player does: open the shareable /join/<CODE> link,
// pick a team, and land on the team's game page. No account involved.
export async function joinAsTeam(
  page: Page,
  joinCode: string,
  teamName: string
) {
  await page.goto(`/join/${joinCode}`);
  await expect(page.getByText("Game found")).toBeVisible();
  await page.getByRole("radio", { name: teamName }).check();
  await page.getByRole("button", { name: "Join team" }).click();
  await page.waitForURL(/\/player\/games\/.+/);
}
