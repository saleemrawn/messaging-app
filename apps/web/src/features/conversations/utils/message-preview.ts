import type { ConversationSummary } from "../types.ts";

const EMPTY_PREVIEW = "No messages yet";

// The latest message, attributed to "You" or the sender's first name, for a
// one-line conversation preview.
function getMessagePreview(
  { latestMessage }: ConversationSummary,
  currentUserId: number,
): string {
  if (!latestMessage) return EMPTY_PREVIEW;

  const author =
    latestMessage.senderId === currentUserId
      ? "You"
      : latestMessage.senderFirstName;
  return `${author}: ${latestMessage.content}`;
}

export { getMessagePreview };
