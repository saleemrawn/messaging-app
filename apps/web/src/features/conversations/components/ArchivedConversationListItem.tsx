import { useFetcher } from "react-router";
import { ARCHIVE_PATH } from "../paths.ts";
import type { ConversationSummary } from "../types.ts";
import { getConversationTitle } from "../utils/conversation-title.ts";
import { formatConversationTimestamp } from "../utils/format-conversation-timestamp.ts";
import { getMessagePreview } from "../utils/message-preview.ts";
import ConversationAvatar from "./ConversationAvatar.tsx";

interface ArchivedConversationListItemProps {
  conversation: ConversationSummary;
  currentUserId: number;
}

// A static row: the archive is only for bringing conversations back, so the
// Unarchive button is its one action.
function ArchivedConversationListItem({
  conversation,
  currentUserId,
}: ArchivedConversationListItemProps) {
  // The action reports its outcome with a toast.
  const fetcher = useFetcher();
  const { id, isGroup, latestMessage, updatedAt } = conversation;
  const title = getConversationTitle(conversation);
  const timestamp = latestMessage?.createdAt ?? updatedAt;
  const isUnarchiving = fetcher.state !== "idle";
  const previewClassName = latestMessage
    ? "truncate text-sm text-muted"
    : "truncate text-sm text-muted italic";

  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center gap-3">
        <ConversationAvatar conversation={conversation} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{title}</p>
          <p className={previewClassName}>
            {getMessagePreview(conversation, currentUserId)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <time dateTime={timestamp} className="text-xs text-muted">
            {formatConversationTimestamp(timestamp)}
          </time>
          <fetcher.Form method="post" action={ARCHIVE_PATH}>
            <input type="hidden" name="conversationId" value={id} />
            <button
              type="submit"
              disabled={isUnarchiving}
              aria-label={
                isGroup
                  ? `Unarchive ${title}`
                  : `Unarchive conversation with ${title}`
              }
              className="rounded-lg border border-line-strong px-3 py-1 text-sm font-medium text-ink hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50"
            >
              {isUnarchiving ? "Unarchiving…" : "Unarchive"}
            </button>
          </fetcher.Form>
        </div>
      </div>
    </li>
  );
}

export default ArchivedConversationListItem;
