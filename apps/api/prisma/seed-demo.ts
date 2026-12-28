import { prisma } from "../src/lib/prisma.ts";
import { VISITOR } from "../src/demo/demo-data.ts";
import { resetDemo } from "../src/demo/demo-reset-repository.ts";
import { supplySeedAvatars } from "./seed-storage.ts";

// Sets up or resets the public demo, leaving real accounts alone. Run with
// `npm run seed:demo -w apps/api`, or `seed:demo:neon` for the Neon branch in
// the root .env.local.

try {
  // Everyone but the visitor, who comes last, has a photo.
  await resetDemo(await supplySeedAvatars(VISITOR));
  console.info("The demo is ready.");
} catch (error: unknown) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
