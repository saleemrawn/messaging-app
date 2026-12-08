import { useId, useState, type SubmitEvent } from "react";
import { useFetcher, useNavigate } from "react-router";
import type { CreateConversationResult } from "../actions.ts";
import { NEW_CONVERSATION_PATH, conversationPath } from "../paths.ts";
import type { Recipient } from "../types.ts";
import { formatFullName } from "../../../shared/utils/full-name.ts";
import FormError from "../../../shared/components/FormError.tsx";

// Matches the API's group name validator.
const MAX_GROUP_NAME_LENGTH = 100;

const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

interface StartConversationFormProps {
  selected: Recipient[];
  // The two-person conversation the caller already has with the one selected
  // person, if any.
  existingConversationId: number | null;
  // Selected people known not to be the caller's contacts.
  nonContacts: Recipient[];
}

interface SubmitLabelState {
  isGroup: boolean;
  hasExisting: boolean;
  isCreating: boolean;
}

function getSubmitLabel({
  isGroup,
  hasExisting,
  isCreating,
}: SubmitLabelState): string {
  if (isGroup) return isCreating ? "Creating…" : "Create group";
  if (hasExisting) return "Message";
  return isCreating ? "Starting…" : "Start conversation";
}

function getNonContactNote(nonContacts: Recipient[]): string {
  const names = listFormat.format(nonContacts.map(formatFullName));
  const asContacts = nonContacts.length === 1 ? "a contact" : "contacts";
  return `Groups can only include your contacts. Add ${names} as ${asContacts} first.`;
}

// The new conversation dialog's footer. One person starts (or opens) a
// two-person conversation; two or more reveal the group options. Both post to
// the same action, which tells them apart by how many recipients it gets.
function StartConversationForm({
  selected,
  existingConversationId,
  nonContacts,
}: StartConversationFormProps) {
  const fetcher = useFetcher<CreateConversationResult>();
  const navigate = useNavigate();
  const nameId = useId();
  const noteId = useId();
  // Kept here, so it survives going back down to one person and up again.
  const [groupName, setGroupName] = useState("");

  const isCreating = fetcher.state !== "idle";
  const error = isCreating ? undefined : fetcher.data?.error;
  const isGroup = selected.length >= 2;
  const isBlocked = isGroup && nonContacts.length > 0;
  const canSubmit = selected.length > 0 && !isBlocked;
  const hasExisting = !isGroup && existingConversationId !== null;
  const label = getSubmitLabel({ isGroup, hasExisting, isCreating });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    if (!canSubmit || isCreating) {
      event.preventDefault();
      return;
    }
    if (hasExisting) {
      event.preventDefault();
      void navigate(conversationPath(existingConversationId));
    }
  }

  return (
    <fetcher.Form
      method="post"
      action={NEW_CONVERSATION_PATH}
      onSubmit={handleSubmit}
      className="flex flex-col gap-3"
    >
      {selected.map(({ id }) => (
        <input key={id} type="hidden" name="recipientId" value={id} />
      ))}
      {isGroup && (
        <div className="flex flex-col gap-2">
          <label htmlFor={nameId} className="text-sm font-medium">
            Group name{" "}
            <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id={nameId}
            name="name"
            autoComplete="off"
            maxLength={MAX_GROUP_NAME_LENGTH}
            placeholder="e.g. Weekend plans"
            value={groupName}
            onChange={(event) => {
              setGroupName(event.target.value);
            }}
            className="rounded-lg border border-line-strong px-3 py-2 focus:border-brand focus:outline-none"
          />
        </div>
      )}
      {isBlocked && (
        <p id={noteId} className="text-sm text-muted">
          {getNonContactNote(nonContacts)}
        </p>
      )}
      <FormError message={error} />
      <button
        type="submit"
        disabled={!canSubmit}
        // aria-disabled rather than disabled keeps focus on it while pending.
        aria-disabled={isCreating}
        aria-describedby={isBlocked ? noteId : undefined}
        className="rounded-lg bg-brand px-4 py-2 font-medium text-white hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 aria-disabled:opacity-60"
      >
        {label}
      </button>
    </fetcher.Form>
  );
}

export default StartConversationForm;
