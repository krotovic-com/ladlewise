import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** Where uploaded files live. Paths are relative to the storage root. */
export interface FileStorage {
  put(relativePath: string, bytes: Uint8Array): Promise<void>;
  read(relativePath: string): Promise<Buffer>;
  remove(relativePath: string): Promise<void>;
}

/** Files on local disk (a Docker volume on the home server). */
export function localStorage(root: string): FileStorage {
  const base = path.resolve(root);
  const resolve = (relativePath: string) => {
    const full = path.resolve(base, relativePath);
    if (!full.startsWith(base + path.sep)) {
      throw new Error(`Path escapes the storage root: ${relativePath}`);
    }
    return full;
  };
  return {
    async put(relativePath, bytes) {
      const full = resolve(relativePath);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, bytes);
    },
    async read(relativePath) {
      return readFile(resolve(relativePath));
    },
    async remove(relativePath) {
      await rm(resolve(relativePath), { force: true });
    },
  };
}
