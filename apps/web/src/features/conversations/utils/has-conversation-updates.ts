import type { ConversationDetail, ConversationSummary } from "../types.ts";

// What the messages page shows: the list and the open conversation, if any.
interface ConversationSnapshot {
  conversations: ConversationSummary[];
  conversation: ConversationDetail | null;
}

// Whether `fresh` differs from what is on screen in anything shown: new
// messages, unread counts, order, names, members or read receipts. Both come
// from the same API mapping, so their key order matches and serialized text is
// a reliable deep comparison.
function hasConversationUpdates(
  current: ConversationSnapshot,
  fresh: ConversationSnapshot,
): boolean {
  return JSON.stringify(current) !== JSON.stringify(fresh);
}

export { hasConversationUpdates };
export type { ConversationSnapshot };
