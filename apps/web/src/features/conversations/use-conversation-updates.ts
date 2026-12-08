import { useState } from "react";
import { isAxiosError } from "axios";
import { isUnauthorizedError } from "../../shared/api/api-errors.ts";
import { useUpdateCheck } from "../../shared/hooks/use-update-check.ts";
import { showErrorToast } from "../../shared/utils/toast.ts";
import { getConversation, getConversations } from "./conversation-service.ts";
import type { MessagesPageData } from "./loaders.ts";
import { UPDATE_CHECK_INTERVAL_MS } from "./update-check-config.ts";
import {
  hasConversationUpdates,
  type ConversationSnapshot,
} from "./utils/has-conversation-updates.ts";

const REFRESH_ERROR = "Couldn't refresh. Please try again.";
const HTTP_NOT_FOUND = 404;

interface ConversationUpdates {
  // The button's check, and the reload it triggers, are in progress.
  isRefreshing: boolean;
  refresh: () => void;
}

async function fetchSnapshot(
  conversationId: number | null,
): Promise<ConversationSnapshot> {
  const [conversations, conversation] = await Promise.all([
    getConversations(),
    conversationId === null ? null : getConversation(conversationId),
  ]);
  return { conversations, conversation };
}

// The list and open conversation, compared with plain GETs: the page's loader
// marks the open conversation read, so it only runs when something changed.
async function hasMessagesPageChanged({
  conversations,
  conversation,
}: MessagesPageData): Promise<boolean> {
  const fresh = await fetchSnapshot(conversation?.id ?? null);
  return hasConversationUpdates({ conversations, conversation }, fresh);
}

// The page's loader handles these: it redirects to login, or away from a
// conversation the caller can no longer open (e.g. removed from it).
function isHandledByLoader(error: unknown): boolean {
  return (
    isUnauthorizedError(error) ||
    (isAxiosError(error) && error.response?.status === HTTP_NOT_FOUND)
  );
}

// Keeps the messages page current (see useUpdateCheck), and backs the
// list's "Tap to refresh" button, which reports a failed check.
function useConversationUpdates(data: MessagesPageData): ConversationUpdates {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const checkForUpdates = useUpdateCheck({
    shown: data,
    hasChanged: hasMessagesPageChanged,
    shouldReloadOnError: isHandledByLoader,
    intervalMs: UPDATE_CHECK_INTERVAL_MS,
  });

  function refresh() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    void checkForUpdates().then((isOk) => {
      if (!isOk) showErrorToast(REFRESH_ERROR);
      setIsRefreshing(false);
    });
  }

  return { isRefreshing, refresh };
}

export { useConversationUpdates };
