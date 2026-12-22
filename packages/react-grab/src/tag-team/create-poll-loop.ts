import { onCleanup, onMount } from "solid-js";
import { IDLE_AFTER_MS, IDLE_POLL_INTERVAL_MS, POLL_INTERVAL_MS } from "./constants.js";

const ACTIVITY_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel"] as const;

// Checks often while someone is using the page and seldom once they stop, so a
// tab left open doesn't use up the comment server's daily requests. `refresh`
// says whether anything changed, because a conversation counts as use too.
export const createPollLoop = (refresh: () => Promise<boolean>): void => {
  let timeoutId = 0;
  let isStopped = false;
  let lastActivityAt = Date.now();
  const isIdle = (): boolean => Date.now() - lastActivityAt > IDLE_AFTER_MS;

  const poll = async (): Promise<void> => {
    if (!document.hidden && (await refresh())) lastActivityAt = Date.now();
    // Two polls can overlap. Clearing first keeps it to one timer.
    window.clearTimeout(timeoutId);
    if (isStopped) return;
    timeoutId = window.setTimeout(poll, isIdle() ? IDLE_POLL_INTERVAL_MS : POLL_INTERVAL_MS);
  };

  onMount(() => {
    const handleActivity = (): void => {
      const wasIdle = isIdle();
      lastActivityAt = Date.now();
      if (wasIdle) void poll();
    };
    const handleVisibilityChange = (): void => {
      if (!document.hidden) void poll();
    };
    void poll();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity, { capture: true, passive: true });
    }
    onCleanup(() => {
      isStopped = true;
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity, { capture: true });
      }
    });
  });
};
