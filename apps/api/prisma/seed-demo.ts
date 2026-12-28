import { prisma } from "../src/lib/prisma.ts";
import { resetDemo } from "./demo-seed.ts";

// Sets up or resets the public demo, leaving real accounts alone. Run with
// `npm run seed:demo -w apps/api`, or `seed:demo:neon` for the Neon branch in
// the root .env.local.

try {
  await resetDemo();
  console.info("The demo is ready.");
} catch (error: unknown) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
