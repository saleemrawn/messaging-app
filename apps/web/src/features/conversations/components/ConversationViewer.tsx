import { useId } from "react";
import type { ConversationDetail } from "../types.ts";
import ConversationHeader from "./ConversationHeader.tsx";
import MessageComposer from "./MessageComposer.tsx";
import MessageList from "./MessageList.tsx";

interface ConversationViewerProps {
  conversation: ConversationDetail;
  currentUserId: number;
  // Account ids of the caller's contacts.
  contactIds: number[];
  // Shown after this conversation is archived; null when it's the only one.
  nextConversationId: number | null;
}

// Keyed by conversation id where it's rendered, so switching conversations
// starts fresh: an empty draft and no earlier archive error.
function ConversationViewer({
  conversation,
  currentUserId,
  contactIds,
  nextConversationId,
}: ConversationViewerProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-1 flex-col bg-canvas"
    >
      <ConversationHeader
        conversation={conversation}
        headingId={headingId}
        contactIds={contactIds}
        nextConversationId={nextConversationId}
      />
      <MessageList conversation={conversation} currentUserId={currentUserId} />
      <MessageComposer shouldAutoFocus={conversation.messages.length === 0} />
    </section>
  );
}

export default ConversationViewer;
