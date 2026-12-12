import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { env } from '../../config/env.js';

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedMimeType = typeof ALLOWED_MIME_TYPES[number];

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface StorageSaveResult {
  storageKey: string;
  sha256: string;
  sizeBytes: number;
}

export interface StorageProvider {
  save(buffer: Buffer, mimeType: AllowedMimeType): Promise<StorageSaveResult>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
}

/**
 * Verifies file magic bytes against declared MIME type to prevent spoofed extensions.
 */
export function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.length < 4) return false;

  switch (mimeType) {
    case 'application/pdf':
      // %PDF
      return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
    case 'image/jpeg':
      // FF D8 FF
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      // 89 50 4E 47 0D 0A 1A 0A
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case 'image/webp':
      // RIFF....WEBP
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    default:
      return false;
  }
}

const MIME_TO_EXT: Record<AllowedMimeType, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export class LocalDiskStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir = env.UPLOAD_DIR) {
    this.baseDir = path.resolve(baseDir);
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async save(buffer: Buffer, mimeType: AllowedMimeType): Promise<StorageSaveResult> {
    const ext = MIME_TO_EXT[mimeType] || '';
    const storageKey = `${crypto.randomBytes(20).toString('hex')}${ext}`;
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const targetPath = path.join(this.baseDir, path.basename(storageKey));

    await fs.promises.writeFile(targetPath, buffer);

    return {
      storageKey,
      sha256,
      sizeBytes: buffer.length,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const safeKey = path.basename(storageKey);
    const targetPath = path.join(this.baseDir, safeKey);
    return fs.promises.readFile(targetPath);
  }

  async delete(storageKey: string): Promise<void> {
    const safeKey = path.basename(storageKey);
    const targetPath = path.join(this.baseDir, safeKey);
    if (fs.existsSync(targetPath)) {
      await fs.promises.unlink(targetPath);
    }
  }
}

export const defaultStorageProvider = new LocalDiskStorageProvider();
