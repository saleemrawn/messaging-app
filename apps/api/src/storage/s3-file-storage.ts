import {
  DeleteObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { FileStorage } from "./file-storage.ts";
import type { S3StorageConfig } from "./storage-config.ts";

// What the storage needs from a client: an S3Client fits, and tests pass a
// fake.
interface S3Sender {
  send(command: PutObjectCommand | DeleteObjectCommand): Promise<unknown>;
}

interface S3FileStorageOptions {
  client: S3Sender;
  bucket: string;
  // Sent by the bucket with every object.
  cacheControl: string;
}

// A client for any S3-compatible service: Supabase Storage, Cloudflare R2, AWS…
function createS3Client(config: S3StorageConfig): S3Client {
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    // The SDK otherwise adds CRC32 checksums that not every compatible service
    // accepts.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

let sharedClient: S3Client | undefined;

// One client per process, so its connections are reused.
function getS3Client(config: S3StorageConfig): S3Client {
  sharedClient ??= createS3Client(config);
  return sharedClient;
}

function createS3FileStorage({
  client,
  bucket,
  cacheControl,
}: S3FileStorageOptions): FileStorage {
  return {
    async put(key, data, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: data,
          ContentType: contentType,
          CacheControl: cacheControl,
        }),
      );
    },

    async delete(key) {
      try {
        await client.send(
          new DeleteObjectCommand({ Bucket: bucket, Key: key }),
        );
      } catch (err: unknown) {
        // S3 and Supabase accept a missing key, but not every service does.
        if (!(err instanceof NoSuchKey)) throw err;
      }
    },
  };
}

export { createS3Client, createS3FileStorage, getS3Client };
export type { S3Sender };
