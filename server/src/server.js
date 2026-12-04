import 'dotenv/config';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDB();
  console.log('Kết nối MongoDB Atlas thành công.');

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Server đang chạy tại http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Không thể khởi động server:', err?.message || err);
  process.exit(1);
});

