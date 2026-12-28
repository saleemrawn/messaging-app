import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { prisma } from "../src/lib/prisma.ts";
import { DEMO_PEOPLE, VISITOR, buildDemo } from "./demo-data.ts";
import { supplySeedAvatars } from "./seed-storage.ts";
import {
  createContacts,
  createConversation,
  createGroup,
  type Tx,
} from "./seed-writer.ts";

const BCRYPT_ROUNDS = 10;
const PASSWORD_BYTES = 32;
// Generous, because every query crosses the network to a hosted database.
const TRANSACTION_TIMEOUT_MS = 60_000;

// Someone may have signed up with a name or email the demo needs. Taking the
// account over would be far worse than stopping.
async function assertNamesAreFree(tx: Tx): Promise<void> {
  const taken = await tx.userAccount.findMany({
    where: {
      isDemo: false,
      OR: [
        { username: { in: DEMO_PEOPLE.map(({ username }) => username) } },
        { user: { email: { in: DEMO_PEOPLE.map(({ email }) => email) } } },
      ],
    },
    select: { username: true },
  });
  if (taken.length > 0) {
    const names = taken.map(({ username }) => username).join(", ");
    throw new Error(
      `Real accounts already use the demo's usernames or emails: ${names}`,
    );
  }
}

// Removes every demo conversation and contact, including any that visitors
// made. The rows really are deleted: they're disposable. The API keeps demo and
// real accounts apart, so a shared conversation means something is wrong, and
// nothing is deleted.
async function deleteDemoActivity(tx: Tx): Promise<void> {
  const conversations = await tx.conversation.findMany({
    where: { userConversations: { some: { userAccount: { isDemo: true } } } },
    select: {
      id: true,
      userConversations: { select: { userAccount: { select: { isDemo: true } } } },
    },
  });
  const shared = conversations.filter(({ userConversations }) =>
    userConversations.some(({ userAccount }) => !userAccount.isDemo),
  );
  if (shared.length > 0) {
    const ids = shared.map(({ id }) => String(id)).join(", ");
    throw new Error(`Real accounts are in demo conversations: ${ids}`);
  }

  const inDemo = { conversationId: { in: conversations.map(({ id }) => id) } };
  await tx.messageReceipt.deleteMany({ where: { message: inDemo } });
  await tx.messageImage.deleteMany({ where: { message: inDemo } });
  await tx.message.deleteMany({ where: inDemo });
  await tx.userConversation.deleteMany({ where: inDemo });
  await tx.conversation.deleteMany({
    where: { id: inDemo.conversationId },
  });
  await tx.contact.deleteMany({ where: { userAccount: { isDemo: true } } });
}

// Creates the demo's accounts, or restores their profiles. Existing accounts
// keep their ids, so visitors who are signed in stay signed in.
async function upsertAccounts(
  tx: Tx,
  password: string,
  avatarKeys: (string | null)[],
): Promise<number[]> {
  const accountIds: number[] = [];
  for (const [index, { username, ...profile }] of DEMO_PEOPLE.entries()) {
    const user = {
      ...profile,
      avatarKey: avatarKeys[index] ?? null,
      deletedAt: null,
    };
    const account = await tx.userAccount.upsert({
      where: { username, isDemo: true },
      create: { username, password, isDemo: true, user: { create: user } },
      update: { password, deletedAt: null, user: { update: user } },
      select: { id: true },
    });
    accountIds.push(account.id);
  }
  return accountIds;
}

// Sets the public demo up, or puts it back to its starting state. Only demo
// accounts and their conversations are touched, and all of it happens or none
// of it does, so it is safe to run on the live database.
async function resetDemo(now = new Date()): Promise<void> {
  // Never shown or stored: the only way in is POST /api/auth/demo.
  const password = await bcrypt.hash(
    randomBytes(PASSWORD_BYTES).toString("base64url"),
    BCRYPT_ROUNDS,
  );
  // Everyone but the visitor, who comes last, has a photo.
  const avatarKeys = await supplySeedAvatars(VISITOR);
  const { conversations, groups, contacts } = buildDemo(now);

  await prisma.$transaction(
    async (tx) => {
      await assertNamesAreFree(tx);
      await deleteDemoActivity(tx);
      const accountIds = await upsertAccounts(tx, password, avatarKeys);
      for (const conversation of conversations) {
        await createConversation(tx, conversation, accountIds);
      }
      for (const group of groups) {
        await createGroup(tx, group, accountIds);
      }
      await createContacts(tx, contacts, accountIds);
    },
    { timeout: TRANSACTION_TIMEOUT_MS },
  );
}

export { resetDemo };
