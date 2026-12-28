import { useEffect, useState } from "react";
import LoadingStatus from "../shared/components/LoadingStatus.tsx";

// Long enough that only a sleeping server, not a slow connection, usually
// gets here.
const SLOW_DELAY_MS = 4_000;

// Shown on first load until the session check and the page's data are in.
// The sidebar needs the current user, so this is just the logo, plus the
// reason for the wait when the hosted API has to wake up (see wake-retry.ts).
function AppLoading() {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setIsSlow(true);
    }, SLOW_DELAY_MS);
    return () => {
      clearTimeout(timeoutId);
    };
  }, []);

  return (
    <div className="relative flex h-dvh items-center justify-center bg-canvas">
      <LoadingStatus label="Loading">
        <p
          aria-hidden="true"
          className="font-serif text-[30px] text-ink motion-safe:animate-pulse"
        >
          messgr.
        </p>
      </LoadingStatus>
      {/* Always rendered, so screen readers announce the text when it appears.
          Positioned so it doesn't move the logo. */}
      <p
        role="status"
        className="absolute inset-x-0 top-1/2 mt-10 px-4 text-center text-muted"
      >
        {isSlow && "Waking up the server. This can take about a minute."}
      </p>
    </div>
  );
}

export default AppLoading;
