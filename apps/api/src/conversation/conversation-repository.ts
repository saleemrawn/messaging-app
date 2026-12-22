import { prisma } from "../lib/prisma.ts";
import { toAvatarUrl } from "../avatar/avatar-url.ts";
import { getMessageImageStorage } from "../message-image/message-image-storage.ts";
import { profileSelect } from "../user/user-profile.ts";
import type {
  MessageImageResBody,
  MessageInput,
} from "../types/message-types.ts";
import type {
  ConversationDetail,
  ConversationParticipant,
  ConversationSummary,
} from "../types/conversation-types.ts";
import type {
  Conversation,
  Message,
  MessageImage,
  Prisma,
  UserAccount,
} from "../../generated/prisma/client.ts";

interface FindOrCreateConversationParams {
  senderId: UserAccount["id"];
  recipientId: UserAccount["id"];
  content?: Message["content"];
}

interface FindOrCreateConversationResult {
  id: Conversation["id"];
  isCreated: boolean;
}

type AddMessageToConversationParams = MessageInput;

interface ListConversationsOptions {
  isArchived: boolean;
}

// The caller's other current members, by first name. Spread into a
// conversation's select.
const otherParticipantsSelect = (userAccountId: UserAccount["id"]) =>
  ({
    userConversations: {
      where: { userAccountId: { not: userAccountId }, deletedAt: null },
      select: {
        userAccount: {
          select: { id: true, user: { select: profileSelect } },
        },
      },
      orderBy: [
        { userAccount: { user: { firstName: "asc" } } },
        { userAccount: { user: { lastName: "asc" } } },
        { userAccountId: "asc" },
      ],
    },
  }) satisfies Prisma.ConversationSelect;

type ParticipantAccount = Prisma.UserAccountGetPayload<{
  select: { id: true; user: { select: typeof profileSelect } };
}>;

const toParticipant = async ({
  id,
  user,
}: Pick<ParticipantAccount, "id"> & {
  user: Pick<
    ParticipantAccount["user"],
    "firstName" | "lastName" | "avatarKey"
  >;
}): Promise<ConversationParticipant> => ({
  id,
  firstName: user.firstName,
  lastName: user.lastName,
  avatarUrl: await toAvatarUrl(user.avatarKey),
});

const toParticipantWithEmail = async (
  account: ParticipantAccount,
): Promise<ConversationDetail["participants"][number]> => ({
  ...(await toParticipant(account)),
  email: account.user.email,
});

const summarySelect = (userAccountId: UserAccount["id"]) =>
  ({
    unreadCount: true,
    conversation: {
      select: {
        id: true,
        isGroup: true,
        name: true,
        updatedAt: true,
        messages: {
          where: { deletedAt: null },
          select: {
            id: true,
            content: true,
            createdAt: true,
            userAccountId: true,
            _count: { select: { images: true } },
            userAccount: { select: { user: { select: { firstName: true } } } },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        ...otherParticipantsSelect(userAccountId),
      },
    },
  }) satisfies Prisma.UserConversationSelect;

type ConversationMembership = Prisma.UserConversationGetPayload<{
  select: ReturnType<typeof summarySelect>;
}>;

// Lists the caller's conversations newest first, each with the other
// participants, the caller's own unread count and only the latest message.
// Either the active list or the archive, never both. Empty conversations
// someone else started stay hidden from both until a message arrives.
const getConversationsByUserAccountId = async (
  userAccountId: UserAccount["id"],
  { isArchived }: ListConversationsOptions,
): Promise<ConversationSummary[]> => {
  const memberships = await prisma.userConversation.findMany({
    where: {
      userAccountId,
      isHidden: false,
      archivedAt: isArchived ? { not: null } : null,
      deletedAt: null,
      conversation: { deletedAt: null },
    },
    select: summarySelect(userAccountId),
    orderBy: { conversation: { updatedAt: "desc" } },
  });

  return Promise.all(memberships.map(toConversationSummary));
};

const toConversationSummary = async ({
  unreadCount,
  conversation,
}: ConversationMembership): Promise<ConversationSummary> => {
  const latestMessage = conversation.messages.at(0);

  return {
    id: conversation.id,
    isGroup: conversation.isGroup,
    name: conversation.name,
    updatedAt: conversation.updatedAt,
    unreadCount,
    participants: await Promise.all(
      conversation.userConversations.map(({ userAccount }) =>
        toParticipant(userAccount),
      ),
    ),
    latestMessage: latestMessage
      ? {
          id: latestMessage.id,
          content: latestMessage.content,
          imageCount: latestMessage._count.images,
          createdAt: latestMessage.createdAt,
          senderId: latestMessage.userAccountId,
          senderFirstName: latestMessage.userAccount.user.firstName,
        }
      : null,
  };
};

// Total unread messages across the caller's live conversations.
const getUnreadCountByUserAccountId = async (
  userAccountId: UserAccount["id"],
): Promise<number> => {
  const { _sum } = await prisma.userConversation.aggregate({
    where: {
      userAccountId,
      deletedAt: null,
      conversation: { deletedAt: null },
    },
    _sum: { unreadCount: true },
  });
  return _sum.unreadCount ?? 0;
};

// True when the account is an active participant of a live conversation.
const isConversationMember = async (
  conversationId: Conversation["id"],
  userAccountId: UserAccount["id"],
): Promise<boolean> => {
  const count = await prisma.userConversation.count({
    where: {
      conversationId,
      userAccountId,
      deletedAt: null,
      conversation: { deletedAt: null },
    },
  });
  return count > 0;
};

const detailSelect = (userAccountId: UserAccount["id"]) =>
  ({
    id: true,
    isGroup: true,
    name: true,
    updatedAt: true,
    messages: {
      where: { deletedAt: null },
      select: {
        id: true,
        content: true,
        createdAt: true,
        userAccount: {
          select: {
            id: true,
            user: {
              select: { firstName: true, lastName: true, avatarKey: true },
            },
          },
        },
        messageReceipts: { select: { userAccountId: true } },
        images: {
          select: { id: true, key: true, width: true, height: true },
          orderBy: { position: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    },
    ...otherParticipantsSelect(userAccountId),
  }) satisfies Prisma.ConversationSelect;

type ConversationWithMessages = Prisma.ConversationGetPayload<{
  select: ReturnType<typeof detailSelect>;
}>;

const toMessageImage = async ({
  id,
  key,
  width,
  height,
}: Pick<
  MessageImage,
  "id" | "key" | "width" | "height"
>): Promise<MessageImageResBody> => ({
  id,
  url: await getMessageImageStorage().getUrl(key),
  width,
  height,
});

// The conversation as the caller sees it, or null when it doesn't exist, is
// deleted, or the caller isn't a participant.
const getConversationById = async (
  id: Conversation["id"],
  userAccountId: UserAccount["id"],
): Promise<ConversationDetail | null> => {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id,
      deletedAt: null,
      userConversations: { some: { userAccountId, deletedAt: null } },
    },
    select: detailSelect(userAccountId),
  });

  return conversation ? toConversationDetail(conversation) : null;
};

const toConversationDetail = async ({
  id,
  isGroup,
  name,
  updatedAt,
  messages,
  userConversations,
}: ConversationWithMessages): Promise<ConversationDetail> => ({
  id,
  isGroup,
  name,
  updatedAt,
  participants: await Promise.all(
    userConversations.map(({ userAccount }) =>
      toParticipantWithEmail(userAccount),
    ),
  ),
  messages: await Promise.all(
    messages.map(async (message) => ({
      id: message.id,
      content: message.content,
      images: await Promise.all(message.images.map(toMessageImage)),
      createdAt: message.createdAt,
      senderId: message.userAccount.id,
      sender: await toParticipant(message.userAccount),
      readBy: message.messageReceipts
        .map((receipt) => receipt.userAccountId)
        .filter((readerId) => readerId !== message.userAccount.id)
        .sort((a, b) => a - b),
    })),
  ),
});

// Returns the live two-person conversation between the accounts, creating it
// if there isn't one. Groups they share don't count. A new conversation without content stays hidden from the
// recipient until its first message; reusing one reveals it to the caller,
// who has explicitly chosen to open it.
const findOrCreateConversation = async ({
  senderId,
  recipientId,
  content,
}: FindOrCreateConversationParams): Promise<FindOrCreateConversationResult> => {
  return await prisma.$transaction(async (tx) => {
    const existing = await tx.conversation.findFirst({
      where: {
        deletedAt: null,
        isGroup: false,
        AND: [
          {
            userConversations: {
              some: { userAccountId: senderId, deletedAt: null },
            },
          },
          {
            userConversations: {
              some: { userAccountId: recipientId, deletedAt: null },
            },
          },
        ],
      },
      select: { id: true },
      orderBy: { updatedAt: "desc" },
    });

    if (existing) {
      await tx.userConversation.updateMany({
        where: { conversationId: existing.id, userAccountId: senderId },
        data: { isHidden: false, archivedAt: null },
      });
      return { id: existing.id, isCreated: false };
    }

    const hasContent = content !== undefined;
    const created = await tx.conversation.create({
      data: {
        userConversations: {
          create: [
            { userAccountId: senderId },
            {
              userAccountId: recipientId,
              unreadCount: hasContent ? 1 : 0,
              isHidden: !hasContent,
            },
          ],
        },
        ...(hasContent && {
          messages: { create: { content, userAccountId: senderId } },
        }),
      },
      select: { id: true },
    });
    return { id: created.id, isCreated: true };
  });
};

// Updates the caller's own membership of a live conversation. Returns false
// when the conversation doesn't exist, is deleted, or the caller isn't a
// participant.
const updateOwnMembership = async (
  conversationId: Conversation["id"],
  userAccountId: UserAccount["id"],
  data: { archivedAt: Date | null; unreadCount?: number },
): Promise<boolean> => {
  const { count } = await prisma.userConversation.updateMany({
    where: {
      conversationId,
      userAccountId,
      deletedAt: null,
      conversation: { deletedAt: null },
    },
    data,
  });
  return count > 0;
};

// Moves the conversation from the caller's list to their archive only; the
// other participant keeps it. The next message reveals it again, history
// intact.
const deleteConversation = (
  conversationId: Conversation["id"],
  userAccountId: UserAccount["id"],
): Promise<boolean> =>
  updateOwnMembership(conversationId, userAccountId, {
    archivedAt: new Date(),
    unreadCount: 0,
  });

// Moves the conversation from the caller's archive back to their list. A no-op
// for one that isn't archived.
const unarchiveConversation = (
  conversationId: Conversation["id"],
  userAccountId: UserAccount["id"],
): Promise<boolean> =>
  updateOwnMembership(conversationId, userAccountId, { archivedAt: null });

// Adds the message, clears the sender's unread count and raises every other
// current member's. A new message reveals a conversation started empty and
// brings it back out of anyone's archive.
const addMessageToConversation = async ({
  conversationId,
  content,
  senderId,
  images,
}: AddMessageToConversationParams) => {
  const conversation = await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      // Set explicitly: Prisma doesn't bump @updatedAt for nested-only writes,
      // and the conversation list is sorted by it.
      updatedAt: new Date(),
      messages: {
        create: {
          content,
          userAccountId: senderId,
          images: {
            create: images.map(({ key, width, height }, position) => ({
              key,
              width,
              height,
              position,
            })),
          },
        },
      },
      userConversations: {
        updateMany: [
          {
            where: { userAccountId: senderId },
            data: {
              unreadCount: 0,
              isHidden: false,
              archivedAt: null,
            },
          },
          {
            where: { userAccountId: { not: senderId }, deletedAt: null },
            data: {
              unreadCount: { increment: 1 },
              isHidden: false,
              archivedAt: null,
            },
          },
        ],
      },
    },
    select: {
      id: true,
      userConversations: {
        select: {
          id: true,
          unreadCount: true,
        },
        orderBy: { id: "asc" },
      },
      messages: {
        select: {
          id: true,
          content: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return conversation;
};

const addMessageReceipts = async ({
  conversationId,
  userAccountId,
}: {
  conversationId: Conversation["id"];
  userAccountId: UserAccount["id"];
}) => {
  return await prisma.$transaction(async (tx) => {
    const messages = await tx.message.findMany({
      where: {
        conversationId,
        userAccountId: { not: userAccountId },
        deletedAt: null,
      },
      select: { id: true },
    });

    const messageIds = messages.map((m) => m.id);

    const receipts = await tx.messageReceipt.createManyAndReturn({
      data: messageIds.map((id) => ({
        messageId: id,
        userAccountId,
        readAt: new Date(),
      })),
      select: { id: true, messageId: true, userAccountId: true, readAt: true },
      skipDuplicates: true,
    });

    await tx.userConversation.updateMany({
      where: { userAccountId, conversationId },
      data: { unreadCount: 0 },
    });

    return receipts;
  });
};

export {
  getConversationsByUserAccountId,
  getUnreadCountByUserAccountId,
  isConversationMember,
  getConversationById,
  findOrCreateConversation,
  deleteConversation,
  unarchiveConversation,
  addMessageToConversation,
  addMessageReceipts,
};
