// Where uploaded images live, picked by STORAGE_DRIVER: this machine's disk
// (the default), or S3-compatible buckets.
interface LocalStorageConfig {
  driver: "local";
}

interface S3StorageConfig {
  driver: "s3";
  endpoint: string;
  region: string;
  // Puts the bucket in the path rather than the host name. Supabase needs it.
  forcePathStyle: boolean;
  accessKeyId: string;
  secretAccessKey: string;
  // Readable by anyone: profile photos.
  publicBucket: string;
  // The public bucket's base URL, without a trailing slash.
  publicUrl: string;
  // Only readable through signed URLs: images sent in messages.
  privateBucket: string;
}

type StorageConfig = LocalStorageConfig | S3StorageConfig;
type Env = Readonly<Record<string, string | undefined>>;

const DEFAULT_REGION = "auto";
const REQUIRED_S3_KEYS = [
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_BUCKET",
  "S3_PRIVATE_BUCKET",
  "STORAGE_PUBLIC_URL",
] as const;
const URL_KEYS = ["S3_ENDPOINT", "STORAGE_PUBLIC_URL"] as const;

// A line like `S3_REGION=` in .env gives an empty string; treat it as unset.
function readOptional(env: Env, key: string): string | undefined {
  const value = env[key];
  return value === "" ? undefined : value;
}

function isHttpUrl(value: string): boolean {
  return /^https?:$/.test(URL.parse(value)?.protocol ?? "");
}

function findS3Problems(env: Env): string[] {
  const missing = REQUIRED_S3_KEYS.filter((key) => !env[key]).map(
    (key) => `${key} is required`,
  );
  const invalidUrls = URL_KEYS.filter((key) => {
    const value = env[key];
    return value && !isHttpUrl(value);
  }).map((key) => `${key} must be an http(s) URL`);
  const forcePathStyle = env.S3_FORCE_PATH_STYLE;

  return [
    ...missing,
    ...invalidUrls,
    ...(forcePathStyle && !["true", "false"].includes(forcePathStyle)
      ? ['S3_FORCE_PATH_STYLE must be "true" or "false"']
      : []),
    // Message images in the public bucket could be read by anyone.
    ...(env.S3_BUCKET && env.S3_BUCKET === env.S3_PRIVATE_BUCKET
      ? ["S3_PRIVATE_BUCKET must be a different bucket from S3_BUCKET"]
      : []),
  ];
}

function readS3Config(env: Env): S3StorageConfig {
  const problems = findS3Problems(env);
  if (problems.length > 0) {
    throw new Error(
      `STORAGE_DRIVER=s3 is not set up correctly:\n- ${problems.join("\n- ")}`,
    );
  }

  const read = (key: (typeof REQUIRED_S3_KEYS)[number]) => env[key] ?? "";
  return {
    driver: "s3",
    endpoint: read("S3_ENDPOINT"),
    region: readOptional(env, "S3_REGION") ?? DEFAULT_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
    accessKeyId: read("S3_ACCESS_KEY_ID"),
    secretAccessKey: read("S3_SECRET_ACCESS_KEY"),
    publicBucket: read("S3_BUCKET"),
    publicUrl: read("STORAGE_PUBLIC_URL").replace(/\/+$/, ""),
    privateBucket: read("S3_PRIVATE_BUCKET"),
  };
}

// Throws with every problem at once, so createApp() refuses to start on a
// half-configured bucket.
function getStorageConfig(env: Env = process.env): StorageConfig {
  const driver = readOptional(env, "STORAGE_DRIVER") ?? "local";
  if (driver === "local") return { driver };
  if (driver === "s3") return readS3Config(env);
  throw new Error(`STORAGE_DRIVER must be "local" or "s3", got "${driver}"`);
}

export { getStorageConfig };
export type { S3StorageConfig, StorageConfig };
