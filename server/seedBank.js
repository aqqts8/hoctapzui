import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './src/config/db.js';
import { upsertSystemQuestionBank } from './src/services/seedBankService.js';

async function run() {
  await connectDB();
  console.log('Đã kết nối MongoDB, đang đồng bộ Ngân hàng đề hệ thống...');

  const summary = await upsertSystemQuestionBank();
  console.log(
    `Hoàn tất đồng bộ ${summary.processed} câu hỏi mẫu (mới thêm: ${summary.upserted}, cập nhật: ${summary.modified}). Tổng kho hệ thống: ${summary.totalSystem} câu.`
  );
  for (const row of summary.subjectSummary) {
    console.log(`  - ${row._id}: ${row.count} câu`);
  }
}

run()
  .catch((err) => {
    console.error('Lỗi khi chạy seed:bank:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

