import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let embeddedMongoServer = null;

async function startEmbeddedMongo() {
  if (embeddedMongoServer) {
    return embeddedMongoServer.getUri();
  }

  const { MongoMemoryServer } = await import('mongodb-memory-server-core');
  const localDataDir =
    process.env.LOCAL_MONGO_PATH?.trim() || path.resolve(__dirname, '../../.local-mongo-data');
  await fs.mkdir(localDataDir, { recursive: true });
  const binary = { version: process.env.MONGOMS_VERSION?.trim() || '6.0.14' };

  try {
    embeddedMongoServer = await MongoMemoryServer.create({
      binary,
      instance: {
        dbName: 'hoctapzui',
        dbPath: localDataDir,
        storageEngine: 'wiredTiger',
      },
    });
  } catch (err) {
    console.warn(
      '[DB] Không thể khởi chạy MongoDB lưu trữ cục bộ, chuyển sang chế độ RAM tạm thời:',
      err?.message || err
    );
    try {
      embeddedMongoServer = await MongoMemoryServer.create({
        binary,
        instance: { dbName: 'hoctapzui' },
      });
    } catch (ramErr) {
      throw new Error(
        `Không thể khởi chạy MongoDB nhúng cục bộ (${ramErr?.message || ramErr}). Hãy cài MongoDB Community hoặc dán MONGO_URI vào server/.env rồi chạy lại.`
      );
    }
  }

  return embeddedMongoServer.getUri();
}

async function resolveConnectionUri(explicitUri) {
  const configured = String(explicitUri || '').trim();
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('MONGO_URI chưa được cấu hình trong biến môi trường.');
  }

  const localUri = 'mongodb://127.0.0.1:27017/hoctapzui';
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(localUri, { serverSelectionTimeoutMS: 2000 });
    console.log('[DB] Kết nối MongoDB cài sẵn trên máy (127.0.0.1:27017) thành công.');
    return null;
  } catch {
    await mongoose.disconnect().catch(() => {});
  }

  console.log(
    '[DB] Không thấy MONGO_URI hoặc MongoDB cài sẵn — đang khởi chạy MongoDB nhúng cục bộ...'
  );
  return startEmbeddedMongo();
}

export async function connectDB(uri = process.env.MONGO_URI) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const targetUri = await resolveConnectionUri(uri);
  if (targetUri) {
    mongoose.set('strictQuery', true);
    await mongoose.connect(targetUri);
  }

  // Ensure partial unique indexes stay synchronized on existing collections
  await Promise.all([
    Submission.syncIndexes().catch(() => {}),
    User.syncIndexes().catch(() => {}),
  ]);
  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect().catch(() => {});
  }
  if (embeddedMongoServer) {
    const serverRef = embeddedMongoServer;
    embeddedMongoServer = null;
    await serverRef.stop().catch(() => {});
  }
}
