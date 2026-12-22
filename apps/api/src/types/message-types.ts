import type {
  Message,
  MessageImage,
  Conversation,
  UserAccount,
} from "../../generated/prisma/client.ts";

// An image already saved to storage, ready to be attached to a message.
type StoredMessageImage = Pick<MessageImage, "key" | "width" | "height">;

interface MessageImageResBody {
  id: MessageImage["id"];
  // Signed and relative to the API base; works without a login until it
  // expires.
  url: string;
  width: MessageImage["width"];
  height: MessageImage["height"];
}

interface MessageInput {
  conversationId: Conversation["id"];
  content: Message["content"];
  senderId: UserAccount["id"];
  images: StoredMessageImage[];
}

interface DeleteMessageInput {
  id: Message["id"];
  userAccountId: UserAccount["id"];
}

interface DeleteMessageReqParams {
  id: Message["id"];
}

interface DeleteMessageResBody {
  id: Message["id"];
  deletedAt: Message["deletedAt"];
}

export type {
  StoredMessageImage,
  MessageImageResBody,
  MessageInput,
  DeleteMessageInput,
  DeleteMessageReqParams,
  DeleteMessageResBody,
};
