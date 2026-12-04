import mongoose from 'mongoose';
import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';

export async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI chưa được cấu hình trong biến môi trường.');
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  // Ensure partial unique indexes stay synchronized on existing Atlas collections
  await Promise.all([
    Submission.syncIndexes().catch(() => {}),
    User.syncIndexes().catch(() => {}),
  ]);
  return mongoose.connection;
}

