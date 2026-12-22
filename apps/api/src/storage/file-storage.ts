// Stores files by key, wherever the driver keeps them. Feature storages
// (avatars, message images) build on it and decide their own URLs.
interface FileStorage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  // Ignores a missing file.
  delete(key: string): Promise<void>;
}

export type { FileStorage };
