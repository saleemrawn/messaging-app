import type { UserSummary } from "../users/types.ts";

// Another member of a conversation, as the caller sees them.
interface ConversationParticipant {
  id: number;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

// The detail view also shows how to reach them.
interface ConversationDetailParticipant extends ConversationParticipant {
  email: string;
}

interface LatestMessage {
  id: number;
  // Empty for a message that only has images.
  content: string;
  imageCount: number;
  createdAt: string;
  senderId: number;
  // Kept with the message, so a preview still names a member who has left.
  senderFirstName: string;
}

// What every conversation shape shares, for titles and avatars.
interface ConversationIdentity {
  isGroup: boolean;
  // Groups only; null shows the members' first names instead.
  name: string | null;
  // Every other current member, by first name. A two-person conversation has
  // exactly one; a group everyone else has left has none.
  participants: ConversationParticipant[];
}

interface ConversationSummary extends ConversationIdentity {
  id: number;
  updatedAt: string;
  unreadCount: number;
  latestMessage: LatestMessage | null;
}

interface MessageImage {
  id: number;
  // Signed and relative to the API. It expires, and changes about once an
  // hour, so don't store it or use it to identify the image.
  url: string;
  width: number;
  height: number;
}

interface ConversationMessage {
  id: number;
  // Empty for a message that only has images.
  content: string;
  images: MessageImage[];
  createdAt: string;
  senderId: number;
  // Included per message, so senders who have left still render.
  sender: ConversationParticipant;
  // Accounts that have read it, never including the sender.
  readBy: number[];
}

interface ConversationDetail extends ConversationIdentity {
  id: number;
  updatedAt: string;
  participants: ConversationDetailParticipant[];
  messages: ConversationMessage[];
}

// Someone the caller can start a conversation with, found by email.
type Recipient = UserSummary;

interface NewMessage {
  content: string;
  images: File[];
}

interface NewGroup {
  memberIds: number[];
  name?: string;
}

export type {
  MessageImage,
  ConversationParticipant,
  ConversationDetailParticipant,
  ConversationIdentity,
  ConversationSummary,
  ConversationDetail,
  ConversationMessage,
  LatestMessage,
  NewGroup,
  NewMessage,
  Recipient,
};
