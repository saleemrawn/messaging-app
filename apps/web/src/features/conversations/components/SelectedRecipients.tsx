import { X } from "lucide-react";
import type { Recipient } from "../types.ts";
import { formatFullName } from "../../../shared/utils/full-name.ts";

interface SelectedRecipientsProps {
  selected: Recipient[];
  onRemove: (recipient: Recipient) => void;
}

// The people picked so far, as chips that each remove their person. They stay
// visible while the search narrows the lists below.
function SelectedRecipients({ selected, onRemove }: SelectedRecipientsProps) {
  if (selected.length === 0) return null;

  return (
    <ul aria-label="Selected people" className="flex flex-wrap gap-2">
      {selected.map((recipient) => {
        const fullName = formatFullName(recipient);
        return (
          <li
            key={recipient.id}
            className="flex items-center gap-1 rounded-full bg-tint py-1 pr-1 pl-3 text-sm font-medium text-ink"
          >
            {fullName}
            <button
              type="button"
              aria-label={`Remove ${fullName}`}
              onClick={() => {
                onRemove(recipient);
              }}
              className="rounded-full p-0.5 text-muted hover:bg-white hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default SelectedRecipients;
