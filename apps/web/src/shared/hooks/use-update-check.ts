import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useNavigation, useRevalidator } from "react-router";

interface UpdateCheckOptions<T> {
  // What the page shows now. A check that started from an older value is
  // dropped, since whatever replaced it was loaded fresh.
  shown: T;
  // Fetches the latest state and says whether it differs from `shown`.
  // Rejects when the fetch fails.
  hasChanged: (shown: T) => Promise<boolean>;
  // Failures the route loaders deal with themselves (e.g. redirecting a 401
  // to login): those reload the page instead of counting as a failed check.
  shouldReloadOnError: (error: unknown) => boolean;
  intervalMs: number;
  // Whether the timer runs; a manual check works either way.
  isEnabled?: boolean;
}

// Runs a check now. Resolves false if it failed, true otherwise.
type CheckForUpdates = () => Promise<boolean>;

interface LatestState<T> {
  shown: T;
  isBusy: boolean;
  revalidate: () => Promise<void>;
  hasChanged: (shown: T) => Promise<boolean>;
  shouldReloadOnError: (error: unknown) => boolean;
}

async function runCheck<T>(
  latestRef: RefObject<LatestState<T>>,
): Promise<boolean> {
  const { shown, isBusy, hasChanged } = latestRef.current;
  // A navigation or reload under way is already bringing fresh data.
  if (isBusy) return true;
  try {
    const isChanged = await hasChanged(shown);
    const latest = latestRef.current;
    if (latest.isBusy || latest.shown !== shown) return true;
    if (isChanged) await latest.revalidate();
    return true;
  } catch (error: unknown) {
    const latest = latestRef.current;
    if (!latest.shouldReloadOnError(error)) return false;
    await latest.revalidate();
    return true;
  }
}

// Keeps a page's loader data current: every `intervalMs` while the tab is
// visible, as soon as it becomes visible again, and whenever the returned
// function is called.
//
// A check fetches just enough to compare with what's shown, and only a
// difference reloads the route loaders. So an unchanged check has no side
// effects of the loaders (like read receipts), and a failed one leaves the
// page as it is, where a failing reload would reach the error page. Hidden
// tabs are skipped. One check runs at a time; a second caller shares it.
function useUpdateCheck<T>({
  shown,
  hasChanged,
  shouldReloadOnError,
  intervalMs,
  isEnabled = true,
}: UpdateCheckOptions<T>): CheckForUpdates {
  const { revalidate, state: revalidationState } = useRevalidator();
  const navigation = useNavigation();
  const isBusy = navigation.state !== "idle" || revalidationState !== "idle";
  const latest: LatestState<T> = {
    shown,
    isBusy,
    revalidate,
    hasChanged,
    shouldReloadOnError,
  };
  const latestRef = useRef(latest);
  const inFlightRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    latestRef.current = latest;
  });

  const check = useCallback((): Promise<boolean> => {
    inFlightRef.current ??= runCheck(latestRef).finally(() => {
      inFlightRef.current = null;
    });
    return inFlightRef.current;
  }, []);

  useEffect(() => {
    if (!isEnabled) return;
    function checkIfVisible() {
      if (!document.hidden) void check();
    }
    const intervalId = setInterval(checkIfVisible, intervalMs);
    document.addEventListener("visibilitychange", checkIfVisible);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", checkIfVisible);
    };
  }, [check, intervalMs, isEnabled]);

  return check;
}

export { useUpdateCheck };
export type { CheckForUpdates };
