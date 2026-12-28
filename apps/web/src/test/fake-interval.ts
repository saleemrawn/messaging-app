import { vi } from "vitest";
import { act } from "@testing-library/react";

// For tests of code that runs on setInterval, like the update checks. Fakes
// only the interval, so MSW, user-event and timeouts keep real time. Undo it
// with vi.useRealTimers().
//
// The faked clock still advances with real time, because findBy and waitFor
// poll with setInterval too. With their polling frozen, a pending request can
// stall until the query times out.
function fakeIntervals(): void {
  vi.useFakeTimers({
    toFake: ["setInterval", "clearInterval"],
    shouldAdvanceTime: true,
  });
}

// Content can appear just before React runs the effect that starts the
// interval, and time advanced before then is lost. Call this first.
async function waitForInterval(): Promise<void> {
  await act(async () => {
    while (vi.getTimerCount() === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
}

export { fakeIntervals, waitForInterval };
