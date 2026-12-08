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
  content: string;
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

interface ConversationMessage {
  id: number;
  content: string;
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
}

interface NewGroup {
  memberIds: number[];
  name?: string;
}

export type {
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
