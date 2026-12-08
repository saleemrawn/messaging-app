import { useId } from "react";
import { useFetcher } from "react-router";
import { UserCheck, UserPlus } from "lucide-react";
import type { GroupFormResult } from "../actions.ts";
import { groupMemberContactPath } from "../paths.ts";
import FormError from "../../../shared/components/FormError.tsx";

interface AddMemberContactButtonProps {
  conversationId: number;
  memberId: number;
  memberName: string;
  isContact: boolean;
}

function getLabel(isAdded: boolean, isAdding: boolean): string {
  if (isAdded) return "Added";
  return isAdding ? "Adding…" : "Add contact";
}

// Saves a group member as a contact. Members who were already contacts get
// nothing; once this one succeeds it stays as "Added" rather than vanishing,
// so keyboard focus isn't dropped inside the dialog. A failure shows inline,
// since a toast would sit under the modal.
function AddMemberContactButton({
  conversationId,
  memberId,
  memberName,
  isContact,
}: AddMemberContactButtonProps) {
  const fetcher = useFetcher<GroupFormResult>();
  const errorId = useId();
  const isAdding = fetcher.state !== "idle";
  const result = isAdding ? undefined : fetcher.data;
  const hasAdded = result?.ok === true;
  const error = result && !result.ok ? result.error : undefined;

  if (isContact && !hasAdded) return null;

  const isAdded = isContact || hasAdded;
  const isUnavailable = isAdded || isAdding;
  const Icon = isAdded ? UserCheck : UserPlus;

  return (
    <fetcher.Form
      method="post"
      action={groupMemberContactPath(conversationId)}
      onSubmit={(event) => {
        if (isUnavailable) event.preventDefault();
      }}
      className="contents"
    >
      <input type="hidden" name="contactId" value={memberId} />
      <button
        type="submit"
        // aria-disabled rather than disabled keeps focus on the button.
        aria-disabled={isUnavailable}
        aria-label={
          isAdded
            ? `${memberName} added to contacts`
            : `Add ${memberName} to contacts`
        }
        aria-describedby={error ? errorId : undefined}
        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-line-strong px-2.5 py-1 text-sm font-medium text-ink hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:hover:bg-transparent"
      >
        <Icon aria-hidden="true" className="size-4" />
        {getLabel(isAdded, isAdding)}
      </button>
      {error && (
        <div className="basis-full">
          <FormError id={errorId} message={error} />
        </div>
      )}
    </fetcher.Form>
  );
}

export default AddMemberContactButton;
