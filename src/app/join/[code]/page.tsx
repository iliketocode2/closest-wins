// Turns a shareable /join/<CODE> link (shown on the projector) into the join
// page with the code already filled in.
import { redirect } from "next/navigation";

export default async function JoinCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const joinCode = code.trim().toUpperCase();

  redirect(/^[A-Z0-9]{6}$/.test(joinCode) ? `/?code=${joinCode}` : "/");
}
