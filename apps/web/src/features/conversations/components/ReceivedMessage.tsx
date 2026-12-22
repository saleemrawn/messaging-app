import type { ConversationMessage } from "../types.ts";
import { formatFullName } from "../../../shared/utils/full-name.ts";
import { formatMessageTimestamp } from "../utils/format-message-timestamp.ts";
import MessageBubble from "./MessageBubble.tsx";
import MessageImages from "./MessageImages.tsx";
import UserAvatar from "../../../shared/components/UserAvatar.tsx";

interface ReceivedMessageProps {
  message: ConversationMessage;
}

// Someone else's message: their avatar on the left, then name, bubble, time.
function ReceivedMessage({ message }: ReceivedMessageProps) {
  const { sender } = message;
  return (
    <li className="flex max-w-[70%] items-start gap-3 self-start">
      <UserAvatar
        firstName={sender.firstName}
        lastName={sender.lastName}
        avatarUrl={sender.avatarUrl}
      />
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        <p className="px-2 text-xs text-muted">
          {formatFullName(sender)}
        </p>
        {message.images.length > 0 && (
          <MessageImages images={message.images} from={sender.firstName} />
        )}
        {message.content && (
          <MessageBubble className="rounded-tl-[4px] bg-bubble text-ink">
            {message.content}
          </MessageBubble>
        )}
        <time dateTime={message.createdAt} className="px-2 text-xs text-muted">
          {formatMessageTimestamp(message.createdAt)}
        </time>
      </div>
    </li>
  );
}

export default ReceivedMessage;
