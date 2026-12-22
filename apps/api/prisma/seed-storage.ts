import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/lib/prisma.ts";
import {
  AVATAR_KEY_PREFIX,
  isUploadKey,
  seedAvatarKey,
} from "../src/avatar/avatar-keys.ts";
import {
  getAvatarStorage,
  getAvatarStorageDir,
} from "../src/avatar/avatar-storage.ts";
import {
  MESSAGE_IMAGE_FILE_NAME_PATTERN,
  MESSAGE_IMAGE_KEY_PREFIX,
} from "../src/message-image/message-image-keys.ts";
import {
  getMessageImageStorage,
  getMessageImageStorageDir,
} from "../src/message-image/message-image-storage.ts";
import { getStorageConfig } from "../src/storage/storage-config.ts";
import { seedAvatarBaseName } from "./seed-data.ts";

// The seed script's file handling: supplying seed photos, and clearing uploads
// that the wiped database no longer refers to.

const SEED_AVATAR_CONTENT_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
} as const;

// Storage keys of the images users uploaded.
interface UploadedKeys {
  avatars: string[];
  messageImages: string[];
}

const isS3 = () => getStorageConfig().driver === "s3";

function getAvatarsDir(): string {
  return path.join(getAvatarStorageDir(), AVATAR_KEY_PREFIX);
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch (_err: unknown) {
    return false;
  }
}

// The key of user `index`'s seed photo, trying each accepted extension, or
// null when no file was supplied. The photos are always read from this
// machine; with S3 they're copied to the bucket too, replacing earlier copies.
async function supplySeedAvatar(index: number): Promise<string | null> {
  const baseName = seedAvatarBaseName(index);
  for (const [extension, contentType] of Object.entries(
    SEED_AVATAR_CONTENT_TYPES,
  )) {
    const fileName = `${baseName}.${extension}`;
    const filePath = path.join(getAvatarsDir(), fileName);
    if (await fileExists(filePath)) {
      const key = seedAvatarKey(fileName);
      if (isS3()) {
        await getAvatarStorage().put(
          key,
          await readFile(filePath),
          contentType,
        );
      }
      return key;
    }
  }
  return null;
}

async function supplySeedAvatars(count: number): Promise<(string | null)[]> {
  const keys = await Promise.all(
    Array.from({ length: count }, (_, index) => supplySeedAvatar(index)),
  );

  const missing = keys.flatMap((key, index) =>
    key ? [] : [seedAvatarBaseName(index)],
  );
  if (missing.length > 0) {
    const extensions = Object.keys(SEED_AVATAR_CONTENT_TYPES).join("/.");
    console.warn(
      `No seed photo for ${missing.join(", ")} in ${getAvatarsDir()} ` +
        `(expected .${extensions}); those users show initials.`,
    );
  }

  return keys;
}

async function listFiles(directory: string): Promise<string[]> {
  return readdir(directory).catch(() => []);
}

// Every upload on this machine, including any left by an earlier database.
async function findLocalUploads(): Promise<UploadedKeys> {
  const [avatarFiles, messageImageFiles] = await Promise.all([
    listFiles(getAvatarsDir()),
    listFiles(path.join(getMessageImageStorageDir(), MESSAGE_IMAGE_KEY_PREFIX)),
  ]);
  return {
    avatars: avatarFiles
      .map((fileName) => `${AVATAR_KEY_PREFIX}${fileName}`)
      .filter(isUploadKey),
    messageImages: messageImageFiles
      .filter((fileName) => MESSAGE_IMAGE_FILE_NAME_PATTERN.test(fileName))
      .map((fileName) => `${MESSAGE_IMAGE_KEY_PREFIX}${fileName}`),
  };
}

// Only what this database refers to, in case the bucket is shared.
async function findDatabaseUploads(): Promise<UploadedKeys> {
  const [users, images] = await Promise.all([
    prisma.user.findMany({
      where: { avatarKey: { not: null } },
      select: { avatarKey: true },
    }),
    prisma.messageImage.findMany({ select: { key: true } }),
  ]);
  return {
    avatars: users
      .map(({ avatarKey }) => avatarKey ?? "")
      .filter(isUploadKey),
    messageImages: images.map(({ key }) => key),
  };
}

// Call it before the tables are wiped, and deleteUploads() after.
function findUploads(): Promise<UploadedKeys> {
  return isS3() ? findDatabaseUploads() : findLocalUploads();
}

async function deleteUploads({
  avatars,
  messageImages,
}: UploadedKeys): Promise<void> {
  const avatarStorage = getAvatarStorage();
  const messageImageStorage = getMessageImageStorage();
  await Promise.all([
    ...avatars.map((key) => avatarStorage.delete(key)),
    ...messageImages.map((key) => messageImageStorage.delete(key)),
  ]);
}

export { supplySeedAvatars, findUploads, deleteUploads };
