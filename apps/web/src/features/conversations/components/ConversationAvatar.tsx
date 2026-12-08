import { Users } from "lucide-react";
import type { ConversationIdentity } from "../types.ts";
import UserAvatar from "../../../shared/components/UserAvatar.tsx";

interface ConversationAvatarProps {
  conversation: ConversationIdentity;
}

// The other person's avatar, or for a group the first two members' avatars
// overlapping in the same footprint. A group with no one else left shows a
// group icon. Hidden from assistive tech, like UserAvatar: the title is always
// shown next to it.
function ConversationAvatar({
  conversation: { isGroup, participants },
}: ConversationAvatarProps) {
  const first = participants.at(0);
  const second = participants.at(1);

  if (!first) {
    return (
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-brand"
      >
        <Users className="size-5" strokeWidth={1.75} />
      </span>
    );
  }

  if (!isGroup || !second) {
    return (
      <UserAvatar
        firstName={first.firstName}
        lastName={first.lastName}
        avatarUrl={first.avatarUrl}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      data-testid="group-avatar"
      className="relative size-11 shrink-0"
    >
      <span className="absolute top-0 left-0">
        <UserAvatar
          size="xs"
          firstName={first.firstName}
          lastName={first.lastName}
          avatarUrl={first.avatarUrl}
        />
      </span>
      <span className="absolute right-0 bottom-0">
        <UserAvatar
          size="xs"
          firstName={second.firstName}
          lastName={second.lastName}
          avatarUrl={second.avatarUrl}
          className="ring-2 ring-canvas"
        />
      </span>
    </span>
  );
}

export default ConversationAvatar;
