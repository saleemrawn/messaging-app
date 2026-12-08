import { useRef, useState } from "react";
import {
  Archive,
  ChevronLeft,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { Link, useFetcher, useLocation } from "react-router";
import {
  CONVERSATIONS_PATH,
  addRecipientContactPath,
  archiveConversationPath,
} from "../paths.ts";
import { useIsSplitView } from "../split-view.ts";
import type {
  ConversationDetail,
  ConversationDetailParticipant,
} from "../types.ts";
import { getConversationTitle } from "../utils/conversation-title.ts";
import ConversationAvatar from "./ConversationAvatar.tsx";
import GroupDetailsDialog from "./GroupDetailsDialog.tsx";

interface ConversationHeaderProps {
  conversation: ConversationDetail;
  headingId: string;
  // Account ids of the caller's contacts.
  contactIds: number[];
  // Opened once this conversation is archived in split view; null, or
  // single-column view, falls back to /conversations.
  nextConversationId: number | null;
}

// Below sm the buttons show only an icon; the label stays for screen readers.
const HEADER_BUTTON_CLASS =
  "flex items-center rounded-lg border border-line p-2 text-sm font-medium text-ink hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 sm:px-3 sm:py-1.5";
const HEADER_ICON_CLASS = "size-4 sm:hidden";
const HEADER_LABEL_CLASS = "max-sm:sr-only";

function getAddContactLabel(isContact: boolean, isAdding: boolean): string {
  if (isContact) return "Added to Contacts";
  return isAdding ? "Adding…" : "Add contact";
}

// Counts the caller too.
function formatMemberCount(participants: unknown[]): string {
  const count = participants.length + 1;
  return `${String(count)} ${count === 1 ? "member" : "members"}`;
}

interface AddContactButtonProps {
  conversationId: number;
  participant: ConversationDetailParticipant;
  isContact: boolean;
}

// Saves the other person in a two-person conversation as a contact.
function AddContactButton({
  conversationId,
  participant,
  isContact,
}: AddContactButtonProps) {
  // Reports failures with a toast.
  const fetcher = useFetcher();
  const isAdding = fetcher.state !== "idle";
  const ContactIcon = isContact ? UserCheck : UserPlus;

  return (
    <fetcher.Form
      method="post"
      action={addRecipientContactPath(conversationId)}
      className="shrink-0"
    >
      <input type="hidden" name="recipientId" value={participant.id} />
      <button
        type="submit"
        disabled={isContact || isAdding}
        className={HEADER_BUTTON_CLASS}
      >
        <ContactIcon aria-hidden="true" className={HEADER_ICON_CLASS} />
        <span className={HEADER_LABEL_CLASS}>
          {getAddContactLabel(isContact, isAdding)}
        </span>
      </button>
    </fetcher.Form>
  );
}

// Opens the group details dialog, which closes on any navigation (including
// leaving the group) and hands focus back to this button when dismissed.
interface GroupDetailsButtonProps {
  conversation: ConversationDetail;
  contactIds: ReadonlySet<number>;
}

function GroupDetailsButton({
  conversation,
  contactIds,
}: GroupDetailsButtonProps) {
  const { key: locationKey } = useLocation();
  const [dialogLocationKey, setDialogLocationKey] = useState<string | null>(
    null,
  );
  if (dialogLocationKey !== null && dialogLocationKey !== locationKey) {
    setDialogLocationKey(null);
  }
  const isDialogOpen = dialogLocationKey === locationKey;
  const buttonRef = useRef<HTMLButtonElement>(null);

  function closeDialog() {
    setDialogLocationKey(null);
    buttonRef.current?.focus();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setDialogLocationKey(locationKey);
        }}
        className={`${HEADER_BUTTON_CLASS} shrink-0`}
      >
        <Users aria-hidden="true" className={HEADER_ICON_CLASS} />
        <span className={HEADER_LABEL_CLASS}>Group details</span>
      </button>
      {isDialogOpen && (
        <GroupDetailsDialog
          conversation={conversation}
          contactIds={contactIds}
          onClose={closeDialog}
        />
      )}
    </>
  );
}

function ConversationHeader({
  conversation,
  headingId,
  contactIds,
  nextConversationId,
}: ConversationHeaderProps) {
  const { id: conversationId, isGroup, participants } = conversation;
  const isSplit = useIsSplitView();
  // Single-column view returns to the list after archiving, not the next one.
  const archiveNextId = isSplit ? nextConversationId : null;
  // Reports its outcome with a toast.
  const archiveFetcher = useFetcher();
  const isArchiving = archiveFetcher.state !== "idle";
  const participant = participants.at(0);
  const contactIdSet = new Set(contactIds);
  const subtitle = isGroup
    ? formatMemberCount(participants)
    : (participant?.email ?? "");

  return (
    <header className="flex flex-col gap-3 border-b border-line px-4 py-5 sm:px-8 sm:py-7">
      <div className="flex items-center gap-3">
        {!isSplit && (
          <Link
            to={CONVERSATIONS_PATH}
            aria-label="Back to conversations"
            className="-ml-2 shrink-0 rounded-lg p-1 text-ink hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-brand"
          >
            <ChevronLeft aria-hidden="true" strokeWidth={1.5} />
          </Link>
        )}
        <ConversationAvatar conversation={conversation} />
        <div className="min-w-0 flex-1">
          <h2
            id={headingId}
            className="truncate font-serif text-[22px] text-ink"
          >
            {getConversationTitle(conversation)}
          </h2>
          <p className="truncate text-xs text-muted">{subtitle}</p>
        </div>
        {isGroup ? (
          <GroupDetailsButton
            conversation={conversation}
            contactIds={contactIdSet}
          />
        ) : (
          participant && (
            <AddContactButton
              conversationId={conversationId}
              participant={participant}
              isContact={contactIdSet.has(participant.id)}
            />
          )
        )}
        <archiveFetcher.Form
          method="post"
          action={archiveConversationPath(conversationId)}
          className="shrink-0"
        >
          {archiveNextId !== null && (
            <input
              type="hidden"
              name="nextConversationId"
              value={archiveNextId}
            />
          )}
          <button
            type="submit"
            disabled={isArchiving}
            className={HEADER_BUTTON_CLASS}
          >
            <Archive aria-hidden="true" className={HEADER_ICON_CLASS} />
            <span className={HEADER_LABEL_CLASS}>
              {isArchiving ? "Archiving…" : "Archive"}
            </span>
          </button>
        </archiveFetcher.Form>
      </div>
    </header>
  );
}

export default ConversationHeader;
