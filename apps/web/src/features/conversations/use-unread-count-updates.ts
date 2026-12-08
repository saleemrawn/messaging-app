import { useMatch, useRouteLoaderData } from "react-router";
import { isUnauthorizedError } from "../../shared/api/api-errors.ts";
import { useUpdateCheck } from "../../shared/hooks/use-update-check.ts";
import { getUnreadCount } from "./conversation-service.ts";
import { UNREAD_COUNT_ROUTE_ID } from "./loaders.ts";
import { MESSAGES_ROUTE_PATH } from "./paths.ts";
import { UPDATE_CHECK_INTERVAL_MS } from "./update-check-config.ts";

async function hasUnreadCountChanged(
  shownCount: number | undefined,
): Promise<boolean> {
  return (await getUnreadCount()) !== shownCount;
}

// Keeps the sidebar's unread total current on every app page except the
// messages page, whose own check (useConversationUpdates) reloads the list the
// total is taken from there. A changed count reloads the route loaders.
function useUnreadCountUpdates(): void {
  const isMessagesPage = useMatch(MESSAGES_ROUTE_PATH) !== null;
  const shownCount = useRouteLoaderData<number | undefined>(
    UNREAD_COUNT_ROUTE_ID,
  );
  useUpdateCheck({
    shown: shownCount,
    hasChanged: hasUnreadCountChanged,
    // The loader redirects a 401 to login.
    shouldReloadOnError: isUnauthorizedError,
    intervalMs: UPDATE_CHECK_INTERVAL_MS,
    isEnabled: !isMessagesPage,
  });
}

export { useUnreadCountUpdates };
