import path from "node:path";
import { GetObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { FileStorage } from "../storage/file-storage.ts";
import { createLocalFileStorage } from "../storage/local-file-storage.ts";
import {
  createS3FileStorage,
  getS3Client,
} from "../storage/s3-file-storage.ts";
import {
  getStorageConfig,
  type S3StorageConfig,
} from "../storage/storage-config.ts";
import { MESSAGE_IMAGE_URL_LIFETIME_SECONDS } from "./message-image-config.ts";
import { getUrlLifetime, signImageKey } from "./message-image-signing.ts";

// Where message images live: local disk, or the private S3 bucket.
interface MessageImageStorage extends FileStorage {
  // A URL that works without a login until it expires, so only hand it to
  // members of the message's conversation. It stays the same for an hour at a
  // time; see getUrlLifetime().
  getUrl(key: string): Promise<string>;
}

const MS_PER_SECOND = 1000;
const DEFAULT_STORAGE_DIR = path.resolve(import.meta.dirname, "../../assets");
// Private keeps shared caches out. No longer than a URL can last.
const S3_CACHE_CONTROL = `private, max-age=${String(MESSAGE_IMAGE_URL_LIFETIME_SECONDS)}, immutable`;

// Read on every call so tests can point it at a temp folder.
function getMessageImageStorageDir(): string {
  return process.env.MESSAGE_IMAGE_STORAGE_DIR ?? DEFAULT_STORAGE_DIR;
}

function createLocalMessageImageStorage(rootDir: string): MessageImageStorage {
  return {
    ...createLocalFileStorage(rootDir, "message image"),

    // Relative to the API base: served by GET /api/message-images/:fileName.
    getUrl(key) {
      const { expires, signature } = signImageKey(key);
      return Promise.resolve(
        `/${key}?expires=${String(expires)}&signature=${signature}`,
      );
    },
  };
}

function createS3MessageImageStorage(
  client: S3Client,
  { privateBucket }: Pick<S3StorageConfig, "privateBucket">,
): MessageImageStorage {
  return {
    ...createS3FileStorage({
      client,
      bucket: privateBucket,
      cacheControl: S3_CACHE_CONTROL,
    }),

    // Signed here without calling the bucket. Dating the signature from the
    // start of the window, not from now, is what keeps the URL the same.
    getUrl: (key) =>
      getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: privateBucket, Key: key }),
        {
          signingDate: new Date(getUrlLifetime().start * MS_PER_SECOND),
          expiresIn: MESSAGE_IMAGE_URL_LIFETIME_SECONDS,
        },
      ),
  };
}

function getMessageImageStorage(): MessageImageStorage {
  const config = getStorageConfig();
  return config.driver === "s3"
    ? createS3MessageImageStorage(getS3Client(config), config)
    : createLocalMessageImageStorage(getMessageImageStorageDir());
}

export {
  createS3MessageImageStorage,
  getMessageImageStorage,
  getMessageImageStorageDir,
};
export type { MessageImageStorage };
