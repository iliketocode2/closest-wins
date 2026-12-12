import { expect, test } from "@playwright/test";

test("home page is the public join page with a host login link", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Join the game" })
  ).toBeVisible();
  await expect(page.getByLabel("Game join code")).toBeVisible();
  await expect(page.getByRole("button", { name: "Find game" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Host login" })).toBeVisible();
});
