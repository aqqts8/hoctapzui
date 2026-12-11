import 'dotenv/config';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { User } from './models/User.js';
import { seedRichDatabase } from '../seeds/seedRichAtlas.js';

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDB();
  console.log('Kết nối cơ sở dữ liệu thành công.');

  if (process.env.NODE_ENV !== 'production' && process.env.DISABLE_AUTO_SEED !== 'true') {
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      console.log('Cơ sở dữ liệu local đang trống — tự động khởi tạo dữ liệu mẫu hoctapzui (9 môn học)...');
      const stats = await seedRichDatabase({ cleanE2e: false });
      console.log(
        `Khởi tạo dữ liệu local hoàn tất (${stats.touchedExams} đề công khai, ${stats.totalSystem} câu ngân hàng).`
      );
    }
  }

  const app = createApp();
  const httpServer = app.listen(PORT, () => {
    console.log(`Server đang chạy tại http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    httpServer.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startServer().catch(async (err) => {
  console.error('Không thể khởi động server:', err?.message || err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
