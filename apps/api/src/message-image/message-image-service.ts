import type { StoredMessageImage } from "../types/message-types.ts";
import { createMessageImageKey } from "./message-image-keys.ts";
import { processMessageImage } from "./message-image-processing.ts";
import { getMessageImageStorage } from "./message-image-storage.ts";

// Deletes images whose message couldn't be saved. A failure leaves an orphaned
// file at worst, so it's logged rather than hiding the original error.
async function discardMessageImages(
  images: StoredMessageImage[],
): Promise<void> {
  const storage = getMessageImageStorage();
  await Promise.all(
    images.map(async ({ key }) => {
      try {
        await storage.delete(key);
      } catch (err: unknown) {
        console.error(`Failed to delete message image ${key}`, err);
      }
    }),
  );
}

async function storeMessageImage(buffer: Buffer): Promise<StoredMessageImage> {
  const { data, contentType, width, height } =
    await processMessageImage(buffer);
  const key = createMessageImageKey();
  await getMessageImageStorage().put(key, data, contentType);
  return { key, width, height };
}

// Processes and stores the uploads in order: all of them, or none if any
// fails. One at a time, because each decoded image can take a lot of memory.
async function storeMessageImages(
  buffers: Buffer[],
): Promise<StoredMessageImage[]> {
  let stored: StoredMessageImage[] = [];
  try {
    for (const buffer of buffers) {
      stored = [...stored, await storeMessageImage(buffer)];
    }
    return stored;
  } catch (err: unknown) {
    await discardMessageImages(stored);
    throw err;
  }
}

export { storeMessageImages, discardMessageImages };
