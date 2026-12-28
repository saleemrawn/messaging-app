import { useId } from "react";
import { useFileDrop } from "../../../shared/hooks/use-file-drop.ts";
import type { ConversationDetail } from "../types.ts";
import { useImageAttachments } from "../use-image-attachments.ts";
import { useSendMessage } from "../use-send-message.ts";
import ConversationHeader from "./ConversationHeader.tsx";
import MessageComposer from "./MessageComposer.tsx";
import MessageList from "./MessageList.tsx";

interface ConversationViewerProps {
  conversation: ConversationDetail;
  currentUserId: number;
  // The shared demo account can only send text.
  isDemo?: boolean;
  // Account ids of the caller's contacts.
  contactIds: number[];
  // Shown after this conversation is archived; null when it's the only one.
  nextConversationId: number | null;
}

// Keyed by conversation id where it's rendered, so switching conversations
// starts fresh: an empty draft and no earlier archive error. Images can be
// dropped anywhere on it to attach them to the draft.
function ConversationViewer({
  conversation,
  currentUserId,
  isDemo = false,
  contactIds,
  nextConversationId,
}: ConversationViewerProps) {
  const headingId = useId();
  const attachments = useImageAttachments();
  const sender = useSendMessage(conversation.id);
  const { isDragging, dropHandlers } = useFileDrop({
    onFiles: attachments.add,
    isDisabled: sender.isSending || isDemo,
  });

  return (
    <section
      aria-labelledby={headingId}
      className="relative flex min-w-0 flex-1 flex-col bg-canvas"
      {...dropHandlers}
    >
      <ConversationHeader
        conversation={conversation}
        headingId={headingId}
        contactIds={contactIds}
        nextConversationId={nextConversationId}
      />
      <MessageList conversation={conversation} currentUserId={currentUserId} />
      <MessageComposer
        attachments={attachments}
        sender={sender}
        isDemo={isDemo}
        shouldAutoFocus={conversation.messages.length === 0}
      />
      {isDragging && (
        // Lets drag events through to the section underneath.
        <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-brand bg-tint/90">
          <p className="font-medium text-brand">Drop images to attach</p>
        </div>
      )}
    </section>
  );
}

export default ConversationViewer;
