import { useEffect, useState } from "react";

// Long enough that only a sleeping server, not a slow connection, usually
// gets here.
const SLOW_DELAY_MS = 4_000;

// Whether the current wait has gone on long enough to need explaining.
function useIsSlow(isWaiting: boolean): boolean {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    if (!isWaiting) return;
    const timeoutId = setTimeout(() => {
      setIsSlow(true);
    }, SLOW_DELAY_MS);
    return () => {
      clearTimeout(timeoutId);
      setIsSlow(false);
    };
  }, [isWaiting]);

  return isWaiting && isSlow;
}

export { useIsSlow };
