import type { Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../lib/prisma.ts";
import { DEMO_USERNAME } from "./demo-config.ts";

interface DemoActivity {
  lastSignInAt: Date | null;
  lastResetAt: Date | null;
}

// Null when the demo hasn't been set up. Checks isDemo as well as the name, so
// a real account that took the username is never handed out.
const findDemoAccountId = async (): Promise<number | null> => {
  const account = await prisma.userAccount.findFirst({
    where: { username: DEMO_USERNAME, isDemo: true, deletedAt: null },
    select: { id: true },
  });
  return account?.id ?? null;
};

// Read from `updatedAt`, which nothing else changes on demo accounts (see
// forbidDemo): a reset updates them all, and a sign-in only the visitor's.
const findDemoActivity = async (
  client: Prisma.TransactionClient = prisma,
): Promise<DemoActivity> => {
  const accounts = await client.userAccount.findMany({
    where: { isDemo: true },
    orderBy: { updatedAt: "desc" },
    select: { username: true, updatedAt: true },
  });
  const visitor = accounts.find(({ username }) => username === DEMO_USERNAME);
  const other = accounts.find(({ username }) => username !== DEMO_USERNAME);
  return {
    lastSignInAt: visitor?.updatedAt ?? null,
    lastResetAt: other?.updatedAt ?? null,
  };
};

const recordDemoSignIn = async (demoAccountId: number): Promise<void> => {
  await prisma.userAccount.update({
    where: { id: demoAccountId },
    data: { updatedAt: new Date() },
  });
};

export { findDemoAccountId, findDemoActivity, recordDemoSignIn };
export type { DemoActivity };
