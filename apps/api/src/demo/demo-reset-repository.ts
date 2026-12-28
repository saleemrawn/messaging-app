import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { prisma } from "../lib/prisma.ts";
import {
  DEMO_IDLE_MS,
  DEMO_MAX_AGE_MS,
  DEMO_USERNAME,
} from "./demo-config.ts";
import { DEMO_PEOPLE, buildDemo } from "./demo-data.ts";
import { findDemoActivity, type DemoActivity } from "./demo-repository.ts";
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
// Shorter, because a visitor is waiting to be signed in.
const SIGN_IN_TIMEOUT_MS = 20_000;

// Storage keys of the demo people's photos, by index in DEMO_PEOPLE.
type AvatarKeys = (string | null)[];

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
// keep their ids, so visitors who are signed in stay signed in. Without
// `avatarKeys` they keep their photos too.
async function upsertAccounts(
  tx: Tx,
  password: string,
  avatarKeys?: AvatarKeys,
): Promise<number[]> {
  const accountIds: number[] = [];
  for (const [index, { username, ...profile }] of DEMO_PEOPLE.entries()) {
    const user = {
      ...profile,
      ...(avatarKeys && { avatarKey: avatarKeys[index] ?? null }),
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

// Never shown or stored: the only way in is POST /api/auth/demo.
function hashRandomPassword(): Promise<string> {
  return bcrypt.hash(
    randomBytes(PASSWORD_BYTES).toString("base64url"),
    BCRYPT_ROUNDS,
  );
}

// Makes resets take turns. Does nothing before the demo is first set up.
async function lockDemo(tx: Tx): Promise<void> {
  await tx.$queryRaw`SELECT id FROM user_accounts WHERE username = ${DEMO_USERNAME} FOR UPDATE`;
}

async function rewriteDemo(
  tx: Tx,
  password: string,
  avatarKeys?: AvatarKeys,
): Promise<void> {
  const { conversations, groups, contacts } = buildDemo(new Date());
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
}

// Sets the public demo up, or puts it back to its starting state. Only demo
// accounts and their conversations are touched, and all of it happens or none
// of it does, so it is safe to run on the live database.
async function resetDemo(avatarKeys?: AvatarKeys): Promise<void> {
  const password = await hashRandomPassword();
  await prisma.$transaction(
    async (tx) => {
      await lockDemo(tx);
      await rewriteDemo(tx, password, avatarKeys);
    },
    { timeout: TRANSACTION_TIMEOUT_MS },
  );
}

const isOlderThan = (date: Date | null, ageMs: number): boolean =>
  date === null || Date.now() - date.getTime() > ageMs;

const isStale = ({ lastSignInAt, lastResetAt }: DemoActivity): boolean =>
  isOlderThan(lastSignInAt, DEMO_IDLE_MS) ||
  isOlderThan(lastResetAt, DEMO_MAX_AGE_MS);

// Resets the demo if nobody can still be signed in to it, or if it's been a
// day. Visitors who arrive together wait for one reset instead of each doing
// their own, so staleness is checked again once it's their turn.
async function resetDemoIfStale(): Promise<void> {
  if (!isStale(await findDemoActivity())) return;

  const password = await hashRandomPassword();
  await prisma.$transaction(
    async (tx) => {
      await lockDemo(tx);
      if (isStale(await findDemoActivity(tx))) await rewriteDemo(tx, password);
    },
    { timeout: SIGN_IN_TIMEOUT_MS },
  );
}

export { resetDemo, resetDemoIfStale };
