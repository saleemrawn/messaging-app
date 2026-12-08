import { prisma } from "../lib/prisma.ts";
import { MAX_GROUP_MEMBERS } from "./conversation-config.ts";
import type {
  Conversation,
  Message,
  UserAccount,
} from "../../generated/prisma/client.ts";

interface CreateGroupParams {
  creatorId: UserAccount["id"];
  memberIds: UserAccount["id"][];
  name: Conversation["name"];
  content?: Message["content"];
}

type AddGroupMembersResult = { ok: true } | { ok: false; reason: "full" };

// Whether the caller is a current member of a live conversation, and whether
// it's a group; null when they aren't, or it doesn't exist.
const findMemberConversation = async (
  conversationId: Conversation["id"],
  userAccountId: UserAccount["id"],
): Promise<Pick<Conversation, "isGroup"> | null> =>
  prisma.conversation.findFirst({
    where: {
      id: conversationId,
      deletedAt: null,
      userConversations: { some: { userAccountId, deletedAt: null } },
    },
    select: { isGroup: true },
  });

// Always a new conversation: unlike two-person ones, groups are never reused.
// Without content it stays hidden from the other members until its first
// message, like a two-person conversation.
const createGroupConversation = async ({
  creatorId,
  memberIds,
  name,
  content,
}: CreateGroupParams): Promise<Pick<Conversation, "id">> => {
  const hasContent = content !== undefined;
  return prisma.conversation.create({
    data: {
      isGroup: true,
      name,
      userConversations: {
        create: [
          { userAccountId: creatorId },
          ...memberIds.map((userAccountId) => ({
            userAccountId,
            unreadCount: hasContent ? 1 : 0,
            isHidden: !hasContent,
          })),
        ],
      },
      ...(hasContent && {
        messages: { create: { content, userAccountId: creatorId } },
      }),
    },
    select: { id: true },
  });
};

// Renames a live group; null clears the name. Membership is checked by the
// caller.
const renameGroup = async (
  conversationId: Conversation["id"],
  name: Conversation["name"],
): Promise<boolean> => {
  const { count } = await prisma.conversation.updateMany({
    where: { id: conversationId, isGroup: true, deletedAt: null },
    data: { name },
  });
  return count > 0;
};

// Adds the accounts to a live group, restoring the memberships of any who left
// before. Current members are skipped. The conversation row is locked so
// concurrent additions can't push it past MAX_GROUP_MEMBERS together.
const addGroupMembers = async (
  conversationId: Conversation["id"],
  memberIds: UserAccount["id"][],
): Promise<AddGroupMembersResult> =>
  prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM conversations WHERE id = ${conversationId} FOR UPDATE`;

    const current = await tx.userConversation.findMany({
      where: { conversationId, deletedAt: null },
      select: { userAccountId: true },
    });
    const currentIds = new Set(current.map((row) => row.userAccountId));
    const newIds = memberIds.filter((id) => !currentIds.has(id));

    if (currentIds.size + newIds.length > MAX_GROUP_MEMBERS) {
      return { ok: false, reason: "full" };
    }

    // Like a new group, an empty one stays hidden until its first message.
    const messageCount = await tx.message.count({
      where: { conversationId, deletedAt: null },
    });
    const membership = {
      isHidden: messageCount === 0,
      unreadCount: 0,
      archivedAt: null,
      deletedAt: null,
    };

    for (const userAccountId of newIds) {
      await tx.userConversation.upsert({
        where: {
          userAccountId_conversationId: { userAccountId, conversationId },
        },
        create: { userAccountId, conversationId, ...membership },
        update: membership,
      });
    }

    return { ok: true };
  });

// Ends the caller's membership of a live group. It leaves their list, archive
// and unread total, and they lose access; the others keep the group. False
// when they aren't a current member of a live group.
const leaveGroup = async (
  conversationId: Conversation["id"],
  userAccountId: UserAccount["id"],
): Promise<boolean> => {
  const { count } = await prisma.userConversation.updateMany({
    where: {
      conversationId,
      userAccountId,
      deletedAt: null,
      conversation: { isGroup: true, deletedAt: null },
    },
    data: { deletedAt: new Date(), unreadCount: 0 },
  });
  return count > 0;
};

export {
  findMemberConversation,
  createGroupConversation,
  renameGroup,
  addGroupMembers,
  leaveGroup,
};
