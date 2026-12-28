import { prisma } from "../lib/prisma.ts";
import { DEMO_USERNAME } from "./demo-config.ts";

// Null when the demo hasn't been set up. Checks isDemo as well as the name, so
// a real account that took the username is never handed out.
const findDemoAccountId = async (): Promise<number | null> => {
  const account = await prisma.userAccount.findFirst({
    where: { username: DEMO_USERNAME, isDemo: true, deletedAt: null },
    select: { id: true },
  });
  return account?.id ?? null;
};

export { findDemoAccountId };
