import { useLayoutEffect, useRef } from "react";
import type { ConversationDetail } from "../types.ts";
import { getReadLabel } from "../utils/read-label.ts";
import ReceivedMessage from "./ReceivedMessage.tsx";
import SentMessage from "./SentMessage.tsx";

// How far above the bottom still counts as following the newest messages.
const FOLLOW_THRESHOLD_PX = 64;

interface MessageListProps {
  conversation: ConversationDetail;
  currentUserId: number;
}

function MessageList({ conversation, currentUserId }: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { id, isGroup, messages, participants } = conversation;
  const emptyGreeting = isGroup
    ? "Say hello to the group!"
    : `Say hello to ${participants.at(0)?.firstName ?? "them"}!`;
  const messageCount = messages.length;
  const isLatestOwn = messages.at(-1)?.senderId === currentUserId;
  // The conversation last pinned, and whether the user was at the bottom
  // before the latest render; scroll events keep it current.
  const pinnedIdRef = useRef<number | null>(null);
  const isFollowingRef = useRef(true);

  function handleScroll() {
    const element = scrollRef.current;
    if (!element) return;
    const distanceFromBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight;
    isFollowingRef.current = distanceFromBottom <= FOLLOW_THRESHOLD_PX;
  }

  // Pin to the newest message when a conversation opens. When a message
  // arrives (the user's own send, or someone else's via the update check),
  // follow it only if the user was at the bottom or sent it, so reading
  // history isn't interrupted. Layout effect so the user never sees the list
  // at the top first.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element || messageCount === 0) return;
    const isNewConversation = pinnedIdRef.current !== id;
    pinnedIdRef.current = id;
    if (isNewConversation || isFollowingRef.current || isLatestOwn) {
      element.scrollTop = element.scrollHeight;
    }
  }, [id, messageCount, isLatestOwn]);

  return (
    // role="log" announces new messages politely; tabIndex lets keyboard
    // users scroll the history.
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      role="log"
      aria-label="Messages"
      tabIndex={0}
      className="relative min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8 focus-visible:outline-2 focus-visible:outline-brand"
    >
      {messageCount === 0 ? (
        <p className="py-8 text-center text-sm text-muted">
          No messages yet. {emptyGreeting}
        </p>
      ) : (
        <ol className="flex flex-col gap-7">
          {messages.map((message) =>
            message.senderId === currentUserId ? (
              <SentMessage
                key={message.id}
                message={message}
                readLabel={getReadLabel(message, conversation)}
              />
            ) : (
              <ReceivedMessage key={message.id} message={message} />
            ),
          )}
        </ol>
      )}
    </div>
  );
}

export default MessageList;
