import type {
  Conversation,
  Message,
  MessageReceipt,
  User,
  UserAccount,
  UserConversation,
} from "../../generated/prisma/client.ts";
import type { ParamsDictionary } from "express-serve-static-core";
import type { MessageImageResBody, MessageInput } from "../types/message-types.ts";
import type { AvatarUrl } from "./user-types.ts";

interface ConversationMemberReqParams extends ParamsDictionary {
  id: string;
}

interface ConversationMemberValidatedReq {
  id: Conversation["id"];
}

interface AddMessageToConversationReqParams extends ParamsDictionary {
  id: string;
}

interface AddMessageToConversationValidatedReq {
  id: Conversation["id"];
  // Trimmed; empty only when the message has images.
  content: Message["content"];
}

// Another member of the conversation, as the caller sees them.
interface ConversationParticipant {
  id: UserAccount["id"];
  firstName: User["firstName"];
  lastName: User["lastName"];
  avatarUrl: AvatarUrl;
}

interface ConversationSummary {
  id: Conversation["id"];
  isGroup: Conversation["isGroup"];
  name: Conversation["name"];
  updatedAt: Conversation["updatedAt"];
  unreadCount: UserConversation["unreadCount"];
  // Every other current member, by first name. A two-person conversation has
  // exactly one; a group everyone else has left has none.
  participants: ConversationParticipant[];
  latestMessage: {
    id: Message["id"];
    content: Message["content"];
    imageCount: number;
    createdAt: Message["createdAt"];
    senderId: UserAccount["id"];
    // Kept with the message, so a preview still names a member who has left.
    senderFirstName: User["firstName"];
  } | null;
}

interface ConversationDetail {
  id: Conversation["id"];
  isGroup: Conversation["isGroup"];
  name: Conversation["name"];
  updatedAt: Conversation["updatedAt"];
  participants: (ConversationParticipant & { email: User["email"] })[];
  messages: {
    id: Message["id"];
    // Empty for a message that only has images.
    content: Message["content"];
    images: MessageImageResBody[];
    createdAt: Message["createdAt"];
    senderId: UserAccount["id"];
    // Included per message, so senders who have left still render.
    sender: ConversationParticipant;
    // Accounts that have read it, never including the sender.
    readBy: UserAccount["id"][];
  }[];
}

interface GetConversationByIdReqParams extends ParamsDictionary {
  id: string;
}

interface GetConversationByIdValidatedReq {
  id: Conversation["id"];
}

interface AddMessageReceiptsReqParams extends ParamsDictionary {
  id: string;
}

interface AddMessageReceiptsValidatedReq {
  id: Conversation["id"];
}

interface DeleteConversationReqParams extends ParamsDictionary {
  id: string;
}

interface DeleteConversationValidatedReq {
  id: Conversation["id"];
}

interface UnarchiveConversationReqParams extends ParamsDictionary {
  id: string;
}

interface UnarchiveConversationValidatedReq {
  id: Conversation["id"];
}

type GetConversationsByUserAccountIdResBody = ConversationSummary[];
type GetArchivedConversationsResBody = ConversationSummary[];

interface GetUnreadCountResBody {
  unreadCount: UserConversation["unreadCount"];
}

type GetConversationByIdResBody = ConversationDetail;

interface CreateConversationReqBody {
  recipientId: UserAccount["id"];
  content?: Message["content"];
}

interface CreateConversationValidatedReq {
  recipientId: UserAccount["id"];
  content?: Message["content"];
}

interface CreateGroupReqBody {
  memberIds: UserAccount["id"][];
  name?: Conversation["name"];
  content?: Message["content"];
}

interface CreateGroupValidatedReq {
  memberIds: UserAccount["id"][];
  // Trimmed; empty means unnamed.
  name?: string;
  content?: Message["content"];
}

interface GroupReqParams extends ParamsDictionary {
  id: string;
}

interface RenameGroupReqBody {
  name: Conversation["name"];
}

interface RenameGroupValidatedReq {
  id: Conversation["id"];
  // Trimmed; null or empty clears the name.
  name: string | null;
}

interface AddGroupMembersReqBody {
  memberIds: UserAccount["id"][];
}

interface AddGroupMembersValidatedReq {
  id: Conversation["id"];
  memberIds: UserAccount["id"][];
}

interface LeaveGroupValidatedReq {
  id: Conversation["id"];
}

type CreateConversationResBody = Pick<Conversation, "id">;
type CreateGroupResBody = Pick<Conversation, "id">;
type GroupResBody = Pick<Conversation, "id">;
type DeleteConversationResBody = Pick<Conversation, "id">;
type UnarchiveConversationResBody = Pick<Conversation, "id">;
type AddMessageToConversationResBody = Pick<Conversation, "id">;
// Images come as files in a multipart body, not as a field.
type AddMessageToConversationReqBody = Omit<
  MessageInput,
  "conversationId" | "images"
>;
type AddMessageReceiptsResBody = MessageReceipt[];

export type {
  ConversationMemberReqParams,
  ConversationMemberValidatedReq,
  ConversationParticipant,
  CreateGroupReqBody,
  CreateGroupValidatedReq,
  CreateGroupResBody,
  GroupReqParams,
  GroupResBody,
  RenameGroupReqBody,
  RenameGroupValidatedReq,
  AddGroupMembersReqBody,
  AddGroupMembersValidatedReq,
  LeaveGroupValidatedReq,
  AddMessageToConversationReqParams,
  AddMessageToConversationValidatedReq,
  ConversationSummary,
  ConversationDetail,
  GetConversationsByUserAccountIdResBody,
  GetArchivedConversationsResBody,
  GetUnreadCountResBody,
  GetConversationByIdReqParams,
  GetConversationByIdValidatedReq,
  GetConversationByIdResBody,
  AddMessageReceiptsReqParams,
  AddMessageReceiptsValidatedReq,
  DeleteConversationReqParams,
  DeleteConversationResBody,
  DeleteConversationValidatedReq,
  UnarchiveConversationReqParams,
  UnarchiveConversationResBody,
  UnarchiveConversationValidatedReq,
  CreateConversationReqBody,
  CreateConversationValidatedReq,
  CreateConversationResBody,
  AddMessageToConversationReqBody,
  AddMessageToConversationResBody,
  AddMessageReceiptsResBody,
};
