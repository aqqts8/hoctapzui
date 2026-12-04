import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from './src/config/db.js';
import { User } from './src/models/User.js';
import { Class } from './src/models/Class.js';
import { Exam } from './src/models/Exam.js';
import { Submission } from './src/models/Submission.js';
import { Question } from './src/models/Question.js';
import { Material } from './src/models/Material.js';
import { Notification } from './src/models/Notification.js';
import { SYSTEM_BANK_QUESTIONS } from './src/data/bank/index.js';
import { upsertSystemQuestionBank } from './src/services/seedBankService.js';
import { seedUsersAndClasses } from './seeds/usersAndClassesSeed.js';
import { seedMaterials } from './seeds/materialsSeed.js';
import { seedExamsAndSubmissions } from './seeds/bankExamsSeed.js';

async function seed() {
  await connectDB();
  console.log('Đã kết nối MongoDB Atlas, đang xóa dữ liệu cũ và khởi tạo dữ liệu THPT mới...');

  await Promise.all([
    Submission.deleteMany({}),
    Exam.deleteMany({}),
    Material.deleteMany({}),
    Class.deleteMany({}),
    Question.deleteMany({}),
    User.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  const commonPassHash = await bcrypt.hash('123456', 10);

  // 1. Seed Admin, 5 THPT Teachers, 20 Students & 6 Classes
  const { adminUser, teacherMap, students, classMap } = await seedUsersAndClasses(commonPassHash);

  // 2. Sync 360 THPT System Questions + 60 Teacher Personal Questions
  const bankSummary = await upsertSystemQuestionBank();

  const personalSeedConfigs = [
    { teacher: teacherMap.toan, subject: 'Toán học', file: 'De-On-Tap-Toan-12.docx' },
    { teacher: teacherMap.ly, subject: 'Vật lý', file: 'Chuyen-De-Vat-Ly-12.docx' },
    { teacher: teacherMap.hoa, subject: 'Hóa học', file: 'Bo-Cau-Hoi-Hoa-THPT.xlsx' },
    { teacher: teacherMap.anh, subject: 'Tiếng Anh', file: 'De-Cuong-Tieng-Anh-12.docx' },
    { teacher: teacherMap.su, subject: 'Lịch sử', file: 'On-Thi-Lich-Su-THPT.pdf' },
  ];

  const personalDocs = [];
  for (const cfg of personalSeedConfigs) {
    const sampleItems = SYSTEM_BANK_QUESTIONS.filter((q) => q.subject === cfg.subject).slice(0, 12);
    sampleItems.forEach((q) => {
      personalDocs.push({
        content: q.content,
        options: q.options.map((o) => ({ key: o.key, text: o.text })),
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        subject: q.subject,
        grade: q.grade,
        topic: q.topic,
        difficulty: q.difficulty,
        tags: q.tags,
        scope: 'personal',
        ownerId: cfg.teacher._id,
        sourceType: 'docx',
        sourceFileName: cfg.file,
      });
    });
  }
  await Question.insertMany(personalDocs);

  // 3. Seed 20 THPT Study Materials
  const createdMaterials = await seedMaterials({ teacherMap, classMap });

  // 4. Seed 16 THPT Exams (approved / pending / rejected / private) & Submissions
  const examStats = await seedExamsAndSubmissions({ adminUser, teacherMap, classMap });

  console.log('Khởi tạo dữ liệu THPT thành công:');
  console.log(`- Quản trị viên (Admin): ${adminUser.email} / 123456`);
  console.log('- Giáo viên (mật khẩu 123456):');
  console.log(`  1. Toán: ${teacherMap.toan.email}`);
  console.log(`  2. Vật lý: ${teacherMap.ly.email}`);
  console.log(`  3. Hóa học: ${teacherMap.hoa.email}`);
  console.log(`  4. Tiếng Anh: ${teacherMap.anh.email}`);
  console.log(`  5. Lịch sử & Địa lý: ${teacherMap.su.email}`);
  console.log(`- Học sinh: hocsinh1@thpt.edu.vn .. hocsinh${students.length}@thpt.edu.vn (mật khẩu 123456)`);
  console.log('- Số lớp học: 6 (LP10A1, LP10A2, LP11A1, LP11B2, THPT12, KH12D1)');
  console.log(`- Tài liệu học tập: ${createdMaterials.length} tài liệu`);
  console.log(
    `- Câu hỏi chuẩn hóa hệ thống: ${bankSummary.totalSystem} câu (${bankSummary.subjectSummary.length} môn THPT)`
  );
  console.log(`- Câu hỏi cá nhân (Đề của tôi): ${personalDocs.length} câu`);
  console.log(
    `- Bộ đề thi THPT (${examStats.totalExams} đề): ${examStats.approvedExams.length} đã duyệt trên Ngân hàng đề, ${examStats.pendingExams.length} chờ duyệt, ${examStats.rejectedExams.length} bị từ chối, ${examStats.privateExams.length} riêng tư`
  );
  console.log(`- Lịch sử bài làm mẫu: ${examStats.totalSubmissions} lượt nộp bài`);
  console.log(`- Thông báo mẫu: ${examStats.totalNotifications || 0} thông báo`);
}

seed()
  .catch((err) => {
    console.error('Lỗi khi chạy seed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
