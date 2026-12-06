"use client";

// Re-fetches server-rendered data on an interval so live game pages stay current.
// Pauses while the tab is hidden or while someone is typing into a non-empty field.

import { useRouter } from "next/navigation";
import { useEffect } from "react";

type AutoRefreshProps = {
  intervalMs?: number;
  pauseWhileTyping?: boolean;
};

function isTyping() {
  const element = document.activeElement;

  return (
    (element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement) &&
    element.value.trim() !== ""
  );
}

export function AutoRefresh({
  intervalMs = 4000,
  pauseWhileTyping = true,
}: AutoRefreshProps) {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      if (
        document.visibilityState === "visible" &&
        !(pauseWhileTyping && isTyping())
      ) {
        router.refresh();
      }

      timer = setTimeout(tick, intervalMs);
    };

    // When a phone wakes up, catch up quickly but give Clerk a moment to
    // refresh its short-lived session token first.
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        timer = setTimeout(tick, 1000);
      }
    };

    timer = setTimeout(tick, intervalMs);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router, intervalMs, pauseWhileTyping]);

  return null;
}
