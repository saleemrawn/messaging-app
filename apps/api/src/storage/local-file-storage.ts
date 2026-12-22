import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FileStorage } from "./file-storage.ts";

// Keeps files under one folder on this machine. `label` names the kind of key in errors, e.g. "avatar".
function createLocalFileStorage(rootDir: string, label: string): FileStorage {
  const root = path.resolve(rootDir);

  // Keys are built by the server, but never let one point outside the root.
  function resolveKey(key: string): string {
    const filePath = path.resolve(root, key);
    if (!filePath.startsWith(`${root}${path.sep}`)) {
      throw new Error(`Invalid ${label} key: ${key}`);
    }
    return filePath;
  }

  return {
    async put(key, data) {
      const filePath = resolveKey(key);
      await mkdir(path.dirname(filePath), { recursive: true });
      // Write then rename, so a reader never sees a half-written file.
      const tempPath = `${filePath}.${randomUUID()}.tmp`;
      try {
        await writeFile(tempPath, data);
        await rename(tempPath, filePath);
      } catch (err: unknown) {
        await rm(tempPath, { force: true });
        throw err;
      }
    },

    async delete(key) {
      await rm(resolveKey(key), { force: true });
    },
  };
}

export { createLocalFileStorage };
