import type { ConversationSummary, LatestMessage } from "../types.ts";

const EMPTY_PREVIEW = "No messages yet";

// The text, or what was sent when there is none: "Photo" or "3 photos".
function describeContent({ content, imageCount }: LatestMessage): string {
  if (content || imageCount === 0) return content;
  return imageCount === 1 ? "Photo" : `${String(imageCount)} photos`;
}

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
  return `${author}: ${describeContent(latestMessage)}`;
}

export { getMessagePreview };
