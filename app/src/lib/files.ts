// The file store for slides, course files and past exam papers, on this computer's disk (LODE_DATA,
// default app/data). Recordings are never uploaded.

import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import { MAX_PDF_BYTES } from "./limits.ts";

export const DATA_DIR = process.env.LODE_DATA ?? path.resolve(process.cwd(), "data");
export const FILES_DIR = path.join(DATA_DIR, "files");
export const WORK_DIR = path.join(DATA_DIR, "work");

export class TooBig extends Error {}

export const ALLOWED_UPLOAD = /\.pdf$/i;

export const safeName = (name: string) => path.basename(name).replace(/[^\w.\- ()]/g, "_").slice(-120).replace(/^\.+/, "_");

const UUID = /^[0-9a-f-]{36}$/;

/**
 * True for a well-formed key: <owner uuid>/<upload uuid>/<safe file name>. A name never starts
 * with a dot (safeName), so "..", which would climb out of the owner's folder, is not a key.
 */
export function validKey(key: string): boolean {
  const parts = key.split("/");
  const [owner, dir, name] = parts;
  return parts.length === 3 && UUID.test(owner) && UUID.test(dir) && !!name && name === safeName(name);
}

export type Opened = { body: Readable; size: number };

/** A stored file as the clean-up job sees it. */
export type Stored = { key: string; modified: number; size: number };

const diskPath = (key: string) => path.join(FILES_DIR, ...key.split("/"));

function dirs(p: string): string[] {
  try {
    return readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return [];
  }
}

const disk = {
  async put(key: string, body: Readable) {
    const file = diskPath(key);
    mkdirSync(path.dirname(file), { recursive: true });
    try {
      await pipeline(body, createWriteStream(file));
    } catch (e) {
      rmSync(path.dirname(file), { recursive: true, force: true }); // never keep half a file
      throw e;
    }
  },
  async exists(key: string) {
    return existsSync(diskPath(key));
  },
  async open(key: string): Promise<Opened | null> {
    return existsSync(diskPath(key)) ? { body: createReadStream(diskPath(key)), size: statSync(diskPath(key)).size } : null;
  },
  async local(key: string) {
    return existsSync(diskPath(key)) ? { path: diskPath(key), done: async () => {} } : null;
  },
  async remove(keys: string[]) {
    // A key's folder holds only that file.
    for (const k of keys.filter(validKey)) rmSync(path.dirname(diskPath(k)), { recursive: true, force: true });
  },
  async *list(owner?: string): AsyncGenerator<Stored> {
    for (const user of owner ? [owner] : dirs(FILES_DIR)) {
      for (const upload of dirs(path.join(FILES_DIR, user))) {
        const dir = path.join(FILES_DIR, user, upload);
        for (const name of readdirSync(dir)) {
          const s = statSync(path.join(dir, name));
          yield { key: `${user}/${upload}/${name}`, modified: s.mtimeMs, size: s.size };
        }
      }
    }
  },
};

// ------------------------------------------------------------------ what the app uses

/** True when the key is the student's own and the file is there. */
export async function ownsKey(userId: string, key: string): Promise<boolean> {
  return key.startsWith(userId + "/") && validKey(key) && disk.exists(key);
}

/** Streams a file into the store (never held in memory). */
export async function saveStream(userId: string, name: string, body: ReadableStream<Uint8Array> | Readable): Promise<string> {
  const key = `${userId}/${randomUUID()}/${safeName(name)}`;
  const src = body instanceof Readable ? body : Readable.fromWeb(body as import("node:stream/web").ReadableStream);
  const max = MAX_PDF_BYTES;
  let bytes = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      bytes += chunk.length;
      done(bytes > max ? new TooBig() : null, chunk);
    },
  });
  // Wait for both sides, so a refused upload's partial file is gone before the answer.
  const [reading, storing] = await Promise.allSettled([pipeline(src, limit), disk.put(key, limit)]);
  if (bytes > max) throw new TooBig();
  if (reading.status === "rejected") throw reading.reason;
  if (storing.status === "rejected") throw storing.reason;
  return key;
}

/** A stored file as a stream, so a large one is never whole in memory. */
export async function openStored(key: string): Promise<Opened | null> {
  return validKey(key) ? disk.open(key) : null;
}

/** A local path for a stored file; call `done` when finished with it. */
export async function localCopy(key: string) {
  return validKey(key) ? disk.local(key) : null;
}

export async function deleteFile(key: string) {
  if (validKey(key)) await disk.remove([key]);
}

export async function deleteFiles(keys: string[]) {
  const ok = keys.filter(validKey);
  if (ok.length) await disk.remove(ok);
}

export function storedFiles(owner?: string) {
  return disk.list(owner);
}
