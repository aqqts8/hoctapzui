import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cloudinaryPkg from 'cloudinary';

const { v2: cloudinary } = cloudinaryPkg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

function sanitizeFolder(folder) {
  const cleaned = String(folder || 'materials')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'materials';
}

function getCloudinaryClient() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME.trim(),
    api_key: process.env.CLOUDINARY_API_KEY.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET.trim(),
    secure: true,
  });
  return cloudinary;
}

function inferResourceType(mimeType = '') {
  const mime = String(mimeType).toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/') || mime.startsWith('video/')) return 'video';
  return 'raw';
}

export function resolveLocalUploadPath(folder, filename) {
  const rawFolder = String(folder || '');
  if (!/^[a-zA-Z0-9_-]{1,50}$/.test(rawFolder)) {
    return null;
  }
  const rawName = String(filename || '');
  const safeName = path.basename(rawName);
  if (!safeName || safeName !== rawName || safeName === '.' || safeName === '..') {
    return null;
  }
  const folderDir = path.resolve(UPLOADS_ROOT, rawFolder);
  const fullPath = path.resolve(folderDir, safeName);
  if (!fullPath.startsWith(`${folderDir}${path.sep}`)) {
    return null;
  }
  return fullPath;
}

function uploadBufferToCloudinary({ buffer, originalName, mimeType, folder }) {
  const client = getCloudinaryClient();
  const safeFolder = sanitizeFolder(folder);
  const ext = path.extname(String(originalName || '')).toLowerCase();
  const baseName = path
    .basename(String(originalName || 'file'), ext)
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 60);
  const publicIdPrefix = baseName ? `${baseName}-${crypto.randomUUID().slice(0, 8)}` : crypto.randomUUID();

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: `he_thong_thi/${safeFolder}`,
        public_id: publicIdPrefix,
        resource_type: 'auto',
      },
      (err, result) => {
        if (err || !result) {
          return reject(err || new Error('Tải tệp lên Cloudinary thất bại.'));
        }
        return resolve({
          url: result.secure_url || result.url,
          publicId: result.public_id || '',
          resourceType: result.resource_type || inferResourceType(mimeType),
          storage: 'cloudinary',
          storedName: '',
          folder: safeFolder,
          fileName: String(originalName || 'file').trim(),
          mimeType: mimeType || 'application/octet-stream',
          size: Number(result.bytes) || buffer.length,
        });
      }
    );

    stream.end(buffer);
  });
}

export async function uploadFileBuffer({ buffer, originalName, mimeType, folder = 'materials' }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Dữ liệu tệp tải lên không hợp lệ.');
  }

  const safeFolder = sanitizeFolder(folder);
  const cleanOriginalName = String(originalName || 'file').trim();

  if (isCloudinaryConfigured()) {
    return uploadBufferToCloudinary({
      buffer,
      originalName: cleanOriginalName,
      mimeType,
      folder: safeFolder,
    });
  }

  const ext = path.extname(cleanOriginalName).toLowerCase();
  const storedName = `${crypto.randomUUID()}${ext}`;
  const targetDir = path.join(UPLOADS_ROOT, safeFolder);
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, storedName), buffer);

  return {
    url: `/api/uploads/local/${safeFolder}/${storedName}`,
    publicId: '',
    resourceType: inferResourceType(mimeType),
    storage: 'local',
    storedName,
    folder: safeFolder,
    fileName: cleanOriginalName,
    mimeType: mimeType || 'application/octet-stream',
    size: buffer.length,
  };
}

export async function deleteStoredFile({ publicId, resourceType, localName, folder = 'materials' } = {}) {
  if (publicId && isCloudinaryConfigured()) {
    try {
      const client = getCloudinaryClient();
      const typesToTry = resourceType ? [resourceType] : ['image', 'video', 'raw'];
      for (const rType of typesToTry) {
        const res = await client.uploader.destroy(publicId, {
          resource_type: rType,
          invalidate: true,
        });
        if (res?.result === 'ok' || res?.result === 'not found') {
          break;
        }
      }
    } catch (err) {
      console.error('[CloudStorage Delete Error]', err?.message || err);
    }
  }

  if (localName) {
    const filePath = resolveLocalUploadPath(folder, localName);
    if (filePath) {
      try {
        await fs.unlink(filePath);
      } catch {
        // Ignore missing local files
      }
    }
  }
}
