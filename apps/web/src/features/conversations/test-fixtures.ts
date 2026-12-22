import type {
  ConversationDetail,
  ConversationDetailParticipant,
  ConversationMessage,
  ConversationParticipant,
  ConversationSummary,
  MessageImage,
} from "./types.ts";

// Builders for test data in the API's conversation shapes.

interface Person {
  id: number;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
}

function toParticipant({
  id,
  firstName,
  lastName,
  avatarUrl = null,
}: Person): ConversationParticipant {
  return { id, firstName, lastName, avatarUrl };
}

interface MessageFields {
  id: number;
  content: string;
  createdAt: string;
  sender: Person;
  readBy?: number[];
  images?: MessageImage[];
}

function buildMessage({
  id,
  content,
  createdAt,
  sender,
  readBy = [],
  images = [],
}: MessageFields): ConversationMessage {
  return {
    id,
    content,
    images,
    createdAt,
    senderId: sender.id,
    sender: toParticipant(sender),
    readBy,
  };
}

// A stored image as the API returns it, 400×300.
function buildImage(id: number): MessageImage {
  return {
    id,
    url: `/message-images/photo-${String(id)}.webp?expires=1&signature=a`,
    width: 400,
    height: 300,
  };
}

interface ConversationFields {
  id: number;
  updatedAt: string;
  messages?: ConversationMessage[];
}

// A two-person conversation with `participant` as the other person.
function buildDirectConversation({
  participant,
  messages = [],
  ...fields
}: ConversationFields & {
  participant: ConversationDetailParticipant;
}): ConversationDetail {
  return {
    ...fields,
    isGroup: false,
    name: null,
    participants: [participant],
    messages,
  };
}

function buildGroupConversation({
  participants,
  name = null,
  messages = [],
  ...fields
}: ConversationFields & {
  participants: ConversationDetailParticipant[];
  name?: string | null;
}): ConversationDetail {
  return { ...fields, isGroup: true, name, participants, messages };
}

// The list entry the API would return for the conversation.
function toConversationSummary(
  { id, isGroup, name, updatedAt, participants, messages }: ConversationDetail,
  unreadCount = 0,
): ConversationSummary {
  const latest = messages.at(-1);
  return {
    id,
    isGroup,
    name,
    updatedAt,
    unreadCount,
    participants: participants.map(toParticipant),
    latestMessage: latest
      ? {
          id: latest.id,
          content: latest.content,
          imageCount: latest.images.length,
          createdAt: latest.createdAt,
          senderId: latest.senderId,
          senderFirstName: latest.sender.firstName,
        }
      : null,
  };
}

export {
  buildImage,
  buildDirectConversation,
  buildGroupConversation,
  buildMessage,
  toConversationSummary,
  toParticipant,
};
