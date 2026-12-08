import { Check } from "lucide-react";
import type { Recipient } from "../types.ts";
import { formatFullName } from "../../../shared/utils/full-name.ts";
import UserAvatar from "../../../shared/components/UserAvatar.tsx";

interface RecipientOptionProps {
  recipient: Recipient;
  isSelected: boolean;
  onToggle: (recipient: Recipient) => void;
}

// A person as one toggle button whose text (name, email) is its accessible
// name; aria-pressed says whether they're selected.
function RecipientOption({
  recipient,
  isSelected,
  onToggle,
}: RecipientOptionProps) {
  const checkClassName = isSelected
    ? "border-brand bg-brand text-white"
    : "border-line-strong";

  return (
    <li>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={() => {
          onToggle(recipient);
        }}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-tint/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand aria-pressed:bg-tint/40"
      >
        <UserAvatar
          firstName={recipient.firstName}
          lastName={recipient.lastName}
          avatarUrl={recipient.avatarUrl}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink">
            {formatFullName(recipient)}
          </span>
          <span className="block truncate text-sm text-muted">
            {recipient.email}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${checkClassName}`}
        >
          {isSelected && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      </button>
    </li>
  );
}

export default RecipientOption;
