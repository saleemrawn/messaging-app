import path from "node:path";
import type { FileStorage } from "../storage/file-storage.ts";
import { createLocalFileStorage } from "../storage/local-file-storage.ts";
import {
  createS3FileStorage,
  getS3Client,
  type S3Sender,
} from "../storage/s3-file-storage.ts";
import {
  getStorageConfig,
  type S3StorageConfig,
} from "../storage/storage-config.ts";

// Where avatar files live: local disk, or the public S3 bucket. Callers only
// ever see keys and URLs.
interface AvatarStorage extends FileStorage {
  getUrl(key: string): Promise<string>;
}

// Keys are content-hashed, so a URL's bytes never change. Public, so shared
// caches and CDNs may keep them too.
const AVATAR_CACHE_CONTROL = "public, max-age=31536000, immutable";
const DEFAULT_STORAGE_DIR = path.resolve(import.meta.dirname, "../../assets");

// Read on every call so tests can point it at a temp folder.
function getAvatarStorageDir(): string {
  return process.env.AVATAR_STORAGE_DIR ?? DEFAULT_STORAGE_DIR;
}

function createLocalAvatarStorage(rootDir: string): AvatarStorage {
  const files = createLocalFileStorage(rootDir, "avatar");

  return {
    ...files,

    // Relative to the API base: served by GET /api/avatars/:fileName.
    getUrl(key) {
      return Promise.resolve(`/${key}`);
    },
  };
}

// The bucket serves these itself, so GET /api/avatars isn't used.
function createS3AvatarStorage(
  client: S3Sender,
  { publicBucket, publicUrl }: S3StorageConfig,
): AvatarStorage {
  return {
    ...createS3FileStorage({
      client,
      bucket: publicBucket,
      cacheControl: AVATAR_CACHE_CONTROL,
    }),
    getUrl: (key) => Promise.resolve(`${publicUrl}/${key}`),
  };
}

function getAvatarStorage(): AvatarStorage {
  const config = getStorageConfig();
  return config.driver === "s3"
    ? createS3AvatarStorage(getS3Client(config), config)
    : createLocalAvatarStorage(getAvatarStorageDir());
}

export {
  AVATAR_CACHE_CONTROL,
  getAvatarStorage,
  getAvatarStorageDir,
  createLocalAvatarStorage,
  createS3AvatarStorage,
};
export type { AvatarStorage };
