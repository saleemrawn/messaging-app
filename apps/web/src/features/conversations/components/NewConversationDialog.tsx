import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type SubmitEvent,
} from "react";
import { useFetcher } from "react-router";
import { X } from "lucide-react";
import type { ContactListResult } from "../loaders.ts";
import {
  NEW_CONVERSATION_CONTACTS_PATH,
  NEW_CONVERSATION_PATH,
} from "../paths.ts";
import type { ConversationSummary, Recipient } from "../types.ts";
import { useEmailLookup } from "../../users/use-email-lookup.ts";
import RecipientOption from "./RecipientOption.tsx";
import SavedContactList from "./SavedContactList.tsx";
import SelectedRecipients from "./SelectedRecipients.tsx";
import StartConversationForm from "./StartConversationForm.tsx";

interface NewConversationDialogProps {
  conversations: ConversationSummary[];
  // Called once the dialog has closed itself (close button, Escape, backdrop).
  // Navigating to a conversation unmounts it without calling this.
  onClose: () => void;
}

// Pick one person for a two-person conversation, or several for a group. The
// email search finds anyone; groups only take saved contacts.
function NewConversationDialog({
  conversations,
  onClose,
}: NewConversationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const inputId = useId();
  const statusId = useId();
  const contactsFetcher = useFetcher<ContactListResult>();
  const [selected, setSelected] = useState<Recipient[]>([]);
  const {
    inputValue,
    setInputValue,
    user: recipient,
    statusMessage,
    isStatusError,
  } = useEmailLookup(NEW_CONVERSATION_PATH);

  const selectedIds = new Set(selected.map(({ id }) => id));
  const contactsResult = contactsFetcher.data;
  const contacts = contactsResult?.ok ? contactsResult.contacts : [];
  // The search match, when they're already a saved contact. They're shown by
  // narrowing the contacts list to them rather than listed a second time.
  const matchingContact = recipient
    ? contacts.find(({ id }) => id === recipient.id)
    : undefined;
  const visibleContacts: ContactListResult | undefined = matchingContact
    ? { ok: true, contacts: [matchingContact] }
    : contactsResult;
  // Unknown until the contacts load; the API turns away non-contacts anyway.
  const nonContacts = contactsResult?.ok
    ? selected.filter(({ id }) => !contacts.some((contact) => contact.id === id))
    : [];
  const onlySelected = selected.length === 1 ? selected.at(0) : undefined;
  const existingConversationId = onlySelected
    ? (findDirectConversation(conversations, onlySelected.id)?.id ?? null)
    : null;
  const title = selected.length >= 2 ? "New group" : "New conversation";
  const { load: loadContacts } = contactsFetcher;

  useEffect(() => {
    void loadContacts(NEW_CONVERSATION_CONTACTS_PATH);
  }, [loadContacts]);

  // showModal() gives focus containment, an inert page behind and Escape.
  // React's autoFocus doesn't set the attribute showModal() looks for, so the
  // email field is focused explicitly.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    inputRef.current?.focus();
  }, []);

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    // Clicks inside the panel target its children; only the backdrop hits
    // the dialog element itself.
    if (event.target === dialogRef.current) closeDialog();
  }

  function toggleRecipient(toggled: Recipient) {
    setSelected((current) =>
      current.some(({ id }) => id === toggled.id)
        ? current.filter(({ id }) => id !== toggled.id)
        : [...current, toggled],
    );
  }

  function removeRecipient(removed: Recipient) {
    setSelected((current) => current.filter(({ id }) => id !== removed.id));
  }

  // Enter in the email field adds the result and clears the field, ready for
  // the next address.
  function handleSearchSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recipient) return;
    if (!selectedIds.has(recipient.id)) {
      setSelected((current) => [...current, recipient]);
    }
    setInputValue("");
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={handleBackdropClick}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-canvas p-0 shadow-xl backdrop:bg-ink/40"
    >
      <div className="flex flex-col gap-4 p-6">
        <header className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-lg font-semibold text-ink">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={closeDialog}
            className="rounded-full p-1 text-muted hover:bg-tint/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-2">
          <label htmlFor={inputId} className="text-sm font-medium">
            To
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="email"
            name="email"
            autoComplete="off"
            placeholder="name@example.com"
            value={inputValue}
            onChange={(event) => {
              setInputValue(event.target.value);
            }}
            aria-describedby={statusId}
            className="rounded-lg border border-line-strong px-3 py-2 focus:border-brand focus:outline-none"
          />
          <p
            id={statusId}
            aria-live="polite"
            className={`min-h-5 text-sm ${isStatusError ? "text-red-600" : "text-muted"}`}
          >
            {statusMessage}
          </p>
        </form>

        <SelectedRecipients selected={selected} onRemove={removeRecipient} />

        {recipient && !matchingContact && (
          <ul aria-label="Search results">
            <RecipientOption
              recipient={recipient}
              isSelected={selectedIds.has(recipient.id)}
              onToggle={toggleRecipient}
            />
          </ul>
        )}

        <SavedContactList
          result={visibleContacts}
          selectedIds={selectedIds}
          onToggle={toggleRecipient}
        />

        <StartConversationForm
          selected={selected}
          existingConversationId={existingConversationId}
          nonContacts={nonContacts}
        />
      </div>
    </dialog>
  );
}

// The caller's two-person conversation with the account, if they have one.
function findDirectConversation(
  conversations: ConversationSummary[],
  accountId: number,
): ConversationSummary | undefined {
  return conversations.find(
    ({ isGroup, participants }) =>
      !isGroup && participants.at(0)?.id === accountId,
  );
}

export default NewConversationDialog;
