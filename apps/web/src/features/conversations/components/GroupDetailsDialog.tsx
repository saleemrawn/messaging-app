import { useId, useLayoutEffect, useRef, type MouseEvent } from "react";
import { X } from "lucide-react";
import type { ConversationDetail } from "../types.ts";
import { getConversationTitle } from "../utils/conversation-title.ts";
import { useCurrentUser } from "../../auth/use-current-user.ts";
import { formatFullName } from "../../../shared/utils/full-name.ts";
import AddGroupMembers from "./AddGroupMembers.tsx";
import AddMemberContactButton from "./AddMemberContactButton.tsx";
import GroupMemberItem from "./GroupMemberItem.tsx";
import LeaveGroupSection from "./LeaveGroupSection.tsx";
import RenameGroupForm from "./RenameGroupForm.tsx";

interface GroupDetailsDialogProps {
  conversation: ConversationDetail;
  // Account ids of the caller's contacts; other members get Add contact.
  contactIds: ReadonlySet<number>;
  // Called once the dialog has closed itself (close button, Escape, backdrop).
  // Leaving the group navigates away, which unmounts it without calling this.
  onClose: () => void;
}

// Rename the group, see and add members, save members as contacts, or leave. Everything shows its
// outcome inside the dialog: a toast would sit under the modal's top layer.
function GroupDetailsDialog({
  conversation,
  contactIds,
  onClose,
}: GroupDetailsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const membersHeadingId = useId();
  const currentUser = useCurrentUser();
  const { id, name, participants } = conversation;
  const memberIds = new Set([currentUser.id, ...participants.map((p) => p.id)]);
  const you = {
    ...currentUser,
    label: `${formatFullName(currentUser)} (you)`,
  };
  const others = participants.map((participant) => ({
    ...participant,
    label: formatFullName(participant),
  }));
  const memberCount = others.length + 1;

  // showModal() gives focus containment, an inert page behind and Escape.
  // Focus starts on Close rather than the name field, so opening the dialog
  // doesn't pop up a keyboard on touch screens.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    closeButtonRef.current?.focus();
  }, []);

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    // Clicks inside the panel target its children; only the backdrop hits
    // the dialog element itself.
    if (event.target === dialogRef.current) closeDialog();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={handleBackdropClick}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-canvas p-0 shadow-xl backdrop:bg-ink/40"
    >
      <div className="flex flex-col gap-5 p-6">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-ink">
              Group details
            </h2>
            <p className="truncate text-sm text-muted">
              {getConversationTitle(conversation)}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Close"
            onClick={closeDialog}
            className="rounded-full p-1 text-muted hover:bg-tint/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <RenameGroupForm conversationId={id} name={name} />

        <section
          aria-labelledby={membersHeadingId}
          className="flex flex-col gap-2"
        >
          <h3 id={membersHeadingId} className="text-sm font-medium">
            Members ({memberCount})
          </h3>
          <ul
            aria-labelledby={membersHeadingId}
            className="flex max-h-64 flex-col gap-1 overflow-y-auto"
          >
            <GroupMemberItem {...you} />
            {others.map((member) => (
              <GroupMemberItem
                key={member.id}
                {...member}
                action={
                  <AddMemberContactButton
                    conversationId={id}
                    memberId={member.id}
                    memberName={member.label}
                    isContact={contactIds.has(member.id)}
                  />
                }
              />
            ))}
          </ul>
          <AddGroupMembers conversationId={id} memberIds={memberIds} />
        </section>

        <LeaveGroupSection conversationId={id} />
      </div>
    </dialog>
  );
}

export default GroupDetailsDialog;
