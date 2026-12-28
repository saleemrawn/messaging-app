import type { Prisma } from "../../generated/prisma/client.ts";
import type {
  SeedContact,
  SeedConversation,
  SeedGroup,
} from "./seed-types.ts";

// Writes built seed data to the database, for the dev seed
// (prisma/populate.ts) and the demo (demo-reset-repository.ts). `accountIds` holds each seed user's account id, by
// user index.

type Tx = Prisma.TransactionClient;

function accountIdFor(accountIds: number[], userIndex: number): number {
  const id = accountIds.at(userIndex);
  if (id === undefined) {
    throw new Error(`No account for user index ${String(userIndex)}`);
  }
  return id;
}

async function createConversation(
  tx: Tx,
  { pair, messages, unreadCounts }: SeedConversation,
  accountIds: number[],
): Promise<void> {
  const createdAt = messages[0]?.createdAt ?? new Date();
  const updatedAt = messages.at(-1)?.createdAt ?? createdAt;

  const conversation = await tx.conversation.create({
    data: {
      createdAt,
      updatedAt,
      userConversations: {
        create: pair.map((userIndex) => ({
          userAccountId: accountIdFor(accountIds, userIndex),
          unreadCount: unreadCounts[userIndex] ?? 0,
          createdAt,
          updatedAt,
        })),
      },
    },
    select: { id: true },
  });

  for (const message of messages) {
    const recipientIndex = pair.find((i) => i !== message.senderIndex);
    await tx.message.create({
      data: {
        content: message.content,
        conversationId: conversation.id,
        userAccountId: accountIdFor(accountIds, message.senderIndex),
        createdAt: message.createdAt,
        updatedAt: message.createdAt,
        ...(message.readAt && recipientIndex !== undefined
          ? {
              messageReceipts: {
                create: {
                  userAccountId: accountIdFor(accountIds, recipientIndex),
                  readAt: message.readAt,
                },
              },
            }
          : {}),
      },
    });
  }
}

async function createGroup(
  tx: Tx,
  { name, memberIndexes, messages, unreadCounts }: SeedGroup,
  accountIds: number[],
): Promise<void> {
  const createdAt = messages[0]?.createdAt ?? new Date();
  const updatedAt = messages.at(-1)?.createdAt ?? createdAt;

  const group = await tx.conversation.create({
    data: {
      isGroup: true,
      name,
      createdAt,
      updatedAt,
      userConversations: {
        create: memberIndexes.map((userIndex) => ({
          userAccountId: accountIdFor(accountIds, userIndex),
          unreadCount: unreadCounts[userIndex] ?? 0,
          createdAt,
          updatedAt,
        })),
      },
    },
    select: { id: true },
  });

  for (const message of messages) {
    await tx.message.create({
      data: {
        content: message.content,
        conversationId: group.id,
        userAccountId: accountIdFor(accountIds, message.senderIndex),
        createdAt: message.createdAt,
        updatedAt: message.createdAt,
        messageReceipts: {
          create: message.reads.map(({ userIndex, readAt }) => ({
            userAccountId: accountIdFor(accountIds, userIndex),
            readAt,
          })),
        },
      },
    });
  }
}

async function createContacts(
  tx: Tx,
  contacts: SeedContact[],
  accountIds: number[],
): Promise<void> {
  await tx.contact.createMany({
    data: contacts.map(([owner, contact]) => ({
      userAccountId: accountIdFor(accountIds, owner),
      contactAccountId: accountIdFor(accountIds, contact),
    })),
  });
}

export { createContacts, createConversation, createGroup };
export type { Tx };
