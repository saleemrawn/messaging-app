import { findDemoAccountId, recordDemoSignIn } from "./demo-repository.ts";
import { resetDemoIfStale } from "./demo-reset-repository.ts";

// Gets the demo ready for a visitor and returns the account to sign them in
// to, or null when the demo hasn't been set up. A used demo is better than
// none, so a failed reset doesn't stop them.
const openDemo = async (): Promise<number | null> => {
  const demoAccountId = await findDemoAccountId();
  if (demoAccountId === null) return null;

  try {
    await resetDemoIfStale();
  } catch (error: unknown) {
    console.error("The demo couldn't be reset:", error);
  }

  await recordDemoSignIn(demoAccountId);
  return demoAccountId;
};

export { openDemo };
