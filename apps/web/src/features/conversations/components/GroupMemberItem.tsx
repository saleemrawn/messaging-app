import type { ReactNode } from "react";
import UserAvatar from "../../../shared/components/UserAvatar.tsx";

interface GroupMemberItemProps {
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  email: string;
  label: string;
  // Shown at the end of the row, e.g. an Add contact button.
  action?: ReactNode;
}

// One row of the group details dialog's member list. Wraps so an action's
// inline error can sit on its own line under the row.
function GroupMemberItem({
  firstName,
  lastName,
  avatarUrl,
  email,
  label,
  action,
}: GroupMemberItemProps) {
  return (
    <li className="flex flex-wrap items-center gap-3 px-1 py-2">
      <UserAvatar
        firstName={firstName}
        lastName={lastName}
        avatarUrl={avatarUrl}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink">{label}</span>
        <span className="block truncate text-sm text-muted">{email}</span>
      </span>
      {action}
    </li>
  );
}

export default GroupMemberItem;
