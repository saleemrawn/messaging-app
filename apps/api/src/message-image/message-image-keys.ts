import { randomUUID } from "node:crypto";

// Provider-neutral object keys stored on MessageImage.key, like avatar keys.
const MESSAGE_IMAGE_KEY_PREFIX = "message-images/";

// The only names the image route will serve; also rules out path traversal.
const MESSAGE_IMAGE_FILE_NAME_PATTERN =
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.webp$/;

function createMessageImageKey(): string {
  return `${MESSAGE_IMAGE_KEY_PREFIX}${randomUUID()}.webp`;
}

function messageImageKeyFor(fileName: string): string {
  return `${MESSAGE_IMAGE_KEY_PREFIX}${fileName}`;
}

export {
  MESSAGE_IMAGE_KEY_PREFIX,
  MESSAGE_IMAGE_FILE_NAME_PATTERN,
  createMessageImageKey,
  messageImageKeyFor,
};
