import type { ConversationIdentity } from "../types.ts";
import { formatFullName } from "../../../shared/utils/full-name.ts";

// First names shown before the rest are summarised as "+N".
const MAX_NAMED_MEMBERS = 3;
const EMPTY_GROUP_TITLE = "Empty group";

// The group's name; otherwise the other person's full name, or the members'
// first names for an unnamed group.
function getConversationTitle({
  isGroup,
  name,
  participants,
}: ConversationIdentity): string {
  if (name) return name;

  const first = participants.at(0);
  if (!first) return EMPTY_GROUP_TITLE;
  if (!isGroup) return formatFullName(first);

  const named = participants
    .slice(0, MAX_NAMED_MEMBERS)
    .map(({ firstName }) => firstName)
    .join(", ");
  const others = participants.length - MAX_NAMED_MEMBERS;
  return others > 0 ? `${named} +${String(others)}` : named;
}

export { getConversationTitle };
