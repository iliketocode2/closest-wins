import { type Page } from "@playwright/test";
import {
  E2E_TEST_SESSION_COOKIE,
  encodeE2ETestSession,
} from "../../src/lib/test-mode";

type E2ESessionInput = {
  email: string;
  name: string;
  role: "ADMIN" | "PLAYER";
};

export async function signInFromPage(page: Page) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue as demo admin" }).click();
  await page.waitForURL(/\/admin$/);
}

export async function createHostTestAccount(
  page: Page,
  input: Pick<E2ESessionInput, "email" | "name">
) {
  await page.goto("/sign-up");
  await page.getByLabel("Host name").fill(input.name);
  await page.getByLabel("Host email").fill(input.email);
  await page.getByRole("button", { name: "Create host test account" }).click();
  await page.waitForURL("/admin");
}

// Hosts sign in with a test session. Players never sign in (see join.ts).

export async function signInWithSession(page: Page, input: E2ESessionInput) {
  await page.context().addCookies([
    {
      name: E2E_TEST_SESSION_COOKIE,
      value: encodeE2ETestSession(input),
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);

  // Destructive admin buttons ask for confirmation; accept it in tests.
  if (input.role === "ADMIN") {
    page.on("dialog", (dialog) => void dialog.accept());
  }

  await page.goto("/dashboard");
  // Admins land on /admin; a signed-in non-admin is sent to the join page.
  await page.waitForURL(input.role === "ADMIN" ? /\/admin$/ : /\/$/);
}

export async function signOut(page: Page) {
  await page.context().clearCookies();
  await page.goto("/");
  await page.waitForURL("/");
}
