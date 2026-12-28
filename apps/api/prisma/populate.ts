import bcrypt from "bcrypt";
import { faker } from "@faker-js/faker";
import { prisma } from "../src/lib/prisma.ts";
import { AVATAR_KEY_PREFIX } from "../src/avatar/avatar-keys.ts";
import type {
  SeedConversation,
  SeedGroup,
  SeedUser,
} from "../src/demo/seed-types.ts";
import { SEED_PASSWORD, buildSeed } from "./seed-data.ts";
import {
  deleteUploads,
  findUploads,
  supplySeedAvatars,
} from "./seed-storage.ts";
import {
  createContacts,
  createConversation,
  createGroup,
  type Tx,
} from "../src/demo/seed-writer.ts";

// Wipes every table and fills it with dev data: USER_COUNT users with a
// conversation between every pair, a few group conversations, and some
// contacts each. Run with `npm run seed -w apps/api`.

const USER_COUNT = 21;
const FAKER_SEED = 2026;
const BCRYPT_ROUNDS = 10;
const TRANSACTION_TIMEOUT_MS = 30_000;

async function createAccounts(
  tx: Tx,
  users: SeedUser[],
  avatarKeys: (string | null)[],
): Promise<number[]> {
  const password = await bcrypt.hash(SEED_PASSWORD, BCRYPT_ROUNDS);
  const accountIds: number[] = [];

  for (const [index, user] of users.entries()) {
    const { firstName, lastName, email, username } = user;
    const avatarKey = avatarKeys[index] ?? null;
    const account = await tx.userAccount.create({
      data: {
        username,
        password,
        user: { create: { firstName, lastName, email, avatarKey } },
      },
      select: { id: true },
    });
    accountIds.push(account.id);
  }

  return accountIds;
}

function sumUnread(
  items: { unreadCounts: Record<number, number> }[],
  userIndex: number,
): number {
  return items.reduce(
    (total, { unreadCounts }) => total + (unreadCounts[userIndex] ?? 0),
    0,
  );
}

function printLogins(
  users: SeedUser[],
  conversations: SeedConversation[],
  groups: SeedGroup[],
  avatarKeys: (string | null)[],
) {
  const rows = users.map(({ username, firstName, lastName }, index) => ({
    username,
    name: `${firstName} ${lastName}`,
    avatar: avatarKeys[index]?.slice(AVATAR_KEY_PREFIX.length) ?? "(initials)",
    groups: groups.filter(({ memberIndexes }) => memberIndexes.includes(index))
      .length,
    unread: sumUnread(conversations, index) + sumUnread(groups, index),
  }));

  console.info(
    `Seeded ${String(users.length)} users, ${String(conversations.length)} conversations and ${String(groups.length)} groups.`,
  );
  console.table(rows);
  console.info(`Password for every user: ${SEED_PASSWORD}`);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed in production");
  }

  faker.seed(FAKER_SEED);
  const { users, conversations, groups, contacts } = buildSeed(
    USER_COUNT,
    new Date(),
  );
  const avatarKeys = await supplySeedAvatars(users.length);
  // Account ids restart and every message is replaced, so earlier uploads
  // would belong to nobody (or, worse, look like someone else's).
  const staleUploads = await findUploads();

  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`
        TRUNCATE TABLE "users", "user_accounts", "conversations", "user_conversations", "messages", "message_images", "message_receipts", "contacts", "rate_limits"
        RESTART IDENTITY CASCADE
      `;

      const accountIds = await createAccounts(tx, users, avatarKeys);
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

  await deleteUploads(staleUploads);
  printLogins(users, conversations, groups, avatarKeys);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e: unknown) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
