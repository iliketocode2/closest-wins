export type AppRole = "ADMIN" | "PLAYER";

export function getDashboardHref(role: AppRole) {
  // Players don't sign in; a signed-in non-admin is sent to the join page.
  return role === "ADMIN" ? "/admin" : "/";
}

export function isAdminRole(role: string | undefined): role is "ADMIN" {
  return role === "ADMIN";
}

export function isPlayerRole(role: string | undefined): role is "PLAYER" {
  return role === "PLAYER";
}
