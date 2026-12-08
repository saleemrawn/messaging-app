import type { ConversationDetail, ConversationMessage } from "../types.ts";

interface ReadLabel {
  text: string;
  // Spelled out for screen readers, e.g. "Read by 1 of 5 members".
  description: string;
}

// The read status under one of the caller's own messages, or null for none.
// Two-person conversations say "Read" once the other person has read it.
// Groups count the current members who have, e.g. "1/5 read"; people who have
// left aren't counted.
function getReadLabel(
  { readBy }: Pick<ConversationMessage, "readBy">,
  {
    isGroup,
    participants,
  }: Pick<ConversationDetail, "isGroup" | "participants">,
): ReadLabel | null {
  if (!isGroup) {
    return readBy.length > 0 ? { text: "Read", description: "Read" } : null;
  }

  const total = participants.length;
  if (total === 0) return null;

  const readers = new Set(readBy);
  const read = participants.filter(({ id }) => readers.has(id)).length;
  return {
    text: `${String(read)}/${String(total)} read`,
    description: `Read by ${String(read)} of ${String(total)} ${total === 1 ? "member" : "members"}`,
  };
}

export { getReadLabel };
export type { ReadLabel };
