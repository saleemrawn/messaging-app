import type { ConversationMessage } from "../types.ts";
import type { ReadLabel } from "../utils/read-label.ts";
import { formatMessageTimestamp } from "../utils/format-message-timestamp.ts";
import MessageBubble from "./MessageBubble.tsx";
import MessageImages from "./MessageImages.tsx";

interface SentMessageProps {
  message: ConversationMessage;
  // "Read", or a group's "1/5 read"; null shows nothing.
  readLabel: ReadLabel | null;
}

// aria-label isn't reliably read out on a plain span, so a terse label like
// "1/5 read" is hidden and spelled out for screen readers instead.
function ReadStatus({ label: { text, description } }: { label: ReadLabel }) {
  if (text === description) return <span>{text}</span>;
  return (
    <>
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{description}</span>
    </>
  );
}

// The logged-in user's message, right-aligned, with its read status.
function SentMessage({ message, readLabel }: SentMessageProps) {
  return (
    <li className="flex max-w-[70%] flex-col items-end gap-1.5 self-end">
      <span className="sr-only">You: </span>
      {message.images.length > 0 && (
        <MessageImages images={message.images} from="you" />
      )}
      {message.content && (
        <MessageBubble className="rounded-tr-[4px] bg-brand text-white">
          {message.content}
        </MessageBubble>
      )}
      <p className="flex gap-1 px-2 text-xs text-muted">
        <time dateTime={message.createdAt}>
          {formatMessageTimestamp(message.createdAt)}
        </time>
        {readLabel && (
          <>
            <span aria-hidden="true">·</span>
            <ReadStatus label={readLabel} />
          </>
        )}
      </p>
    </li>
  );
}

export default SentMessage;
