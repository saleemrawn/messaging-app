import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import { UserPlus } from "lucide-react";
import type { GroupFormResult } from "../actions.ts";
import type { ContactListResult } from "../loaders.ts";
import { NEW_CONVERSATION_CONTACTS_PATH, groupMembersPath } from "../paths.ts";
import type { Recipient } from "../types.ts";
import FormError from "../../../shared/components/FormError.tsx";
import SavedContactList from "./SavedContactList.tsx";

interface AddGroupMembersProps {
  conversationId: number;
  // Everyone already in the group, the caller included.
  memberIds: ReadonlySet<number>;
}

const SECONDARY_BUTTON_CLASS =
  "rounded-lg border border-line-strong px-3 py-2 text-sm font-medium text-ink hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

// "Add members" opens a pick list of the caller's contacts who aren't in the
// group yet. Once they're added the list closes, and the dialog's member list
// shows them after the page revalidates.
function AddGroupMembers({ conversationId, memberIds }: AddGroupMembersProps) {
  const fetcher = useFetcher<GroupFormResult>();
  const contactsFetcher = useFetcher<ContactListResult>();
  const [isOpen, setIsOpen] = useState(false);
  const [selected, setSelected] = useState<Recipient[]>([]);
  // The last result acted on, so a success closes the list exactly once.
  const [handledResult, setHandledResult] = useState(fetcher.data);
  if (fetcher.data !== handledResult) {
    setHandledResult(fetcher.data);
    if (fetcher.data?.ok) {
      setIsOpen(false);
      setSelected([]);
    }
  }

  const isAdding = fetcher.state !== "idle";
  const result = isAdding ? undefined : fetcher.data;
  const error = result && !result.ok ? result.error : undefined;
  const selectedIds = new Set(selected.map(({ id }) => id));
  const { load: loadContacts } = contactsFetcher;

  useEffect(() => {
    if (isOpen) void loadContacts(NEW_CONVERSATION_CONTACTS_PATH);
  }, [isOpen, loadContacts]);

  function toggleContact(contact: Recipient) {
    setSelected((current) =>
      current.some(({ id }) => id === contact.id)
        ? current.filter(({ id }) => id !== contact.id)
        : [...current, contact],
    );
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
        }}
        className={`flex items-center justify-center gap-2 ${SECONDARY_BUTTON_CLASS}`}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        Add members
      </button>
    );
  }

  return (
    <fetcher.Form
      method="post"
      action={groupMembersPath(conversationId)}
      onSubmit={(event) => {
        if (isAdding || selected.length === 0) event.preventDefault();
      }}
      className="flex flex-col gap-3"
    >
      {selected.map(({ id }) => (
        <input key={id} type="hidden" name="memberId" value={id} />
      ))}
      <SavedContactList
        result={contactsFetcher.data}
        selectedIds={selectedIds}
        onToggle={toggleContact}
        excludeIds={memberIds}
      />
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            setSelected([]);
          }}
          className={SECONDARY_BUTTON_CLASS}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={selected.length === 0}
          aria-disabled={isAdding}
          className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 aria-disabled:opacity-60"
        >
          {isAdding ? "Adding…" : "Add to group"}
        </button>
      </div>
    </fetcher.Form>
  );
}

export default AddGroupMembers;
