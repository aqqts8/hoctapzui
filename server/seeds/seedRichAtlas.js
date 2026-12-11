import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Class } from '../src/models/Class.js';
import { Exam } from '../src/models/Exam.js';
import { Submission } from '../src/models/Submission.js';
import { Question } from '../src/models/Question.js';
import { Material } from '../src/models/Material.js';
import { Notification } from '../src/models/Notification.js';
import { SYSTEM_BANK_QUESTIONS } from '../src/data/bank/index.js';
import { upsertSystemQuestionBank } from '../src/services/seedBankService.js';
import { buildAttemptSnapshot, gradeSubmission } from '../src/services/examEngine.js';
import {
  EXTRA_CLASS_SPECS,
  EXTRA_MATERIAL_SPECS,
  EXTRA_PENDING_EXAMS_SPECS,
  EXTRA_PUBLIC_EXAMS_SPECS,
  EXTRA_STUDENT_NAMES,
  FLAGSHIP_EXTRA_QUESTIONS,
  GUEST_PROFILES,
  NEW_TEACHER_SPECS,
  STUDENT_SCHOOLS,
} from './richExamData.js';

function pickSubjectQuestions(subject, preferredGrade = '', count = 12, offset = 0) {
  const sameSubject = SYSTEM_BANK_QUESTIONS.filter((q) => q.subject === subject);
  const matchingGrade = preferredGrade
    ? sameSubject.filter((q) => q.grade === preferredGrade)
    : sameSubject;
  const fallbackPool = sameSubject.filter((q) => q.grade !== preferredGrade);
  const ordered = [...matchingGrade, ...fallbackPool];

  const picked = [];
  const seen = new Set();
  for (let i = 0; i < ordered.length && picked.length < count; i += 1) {
    const q = ordered[(offset + i) % ordered.length];
    if (seen.has(q.content)) continue;
    seen.add(q.content);
    picked.push({
      questionType: 'mcq',
      points: 1,
      content: q.content,
      options: q.options.map((o) => ({ key: o.key, text: o.text })),
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || '',
    });
  }
  return picked;
}

function buildFlagshipQuestions(subject) {
  const mcqPart = pickSubjectQuestions(subject, '', 8, 0);
  const extras = FLAGSHIP_EXTRA_QUESTIONS[subject];
  if (!extras) return mcqPart;

  const tfPart = (extras.trueFalse || []).map((tf) => ({
    questionType: 'true_false',
    points: 1,
    content: tf.content,
    subQuestions: tf.subQuestions.map((s) => ({
      key: s.key,
      text: s.text,
      isTrue: Boolean(s.isTrue),
    })),
    explanation: tf.explanation || '',
  }));

  const shortPart = (extras.shortAnswer || []).map((sa) => ({
    questionType: 'short_answer',
    points: 1,
    content: sa.content,
    correctText: sa.correctText,
    acceptedAnswers: sa.acceptedAnswers || [sa.correctText],
    explanation: sa.explanation || '',
  }));

  const essayPart = extras.essay
    ? [
        {
          questionType: 'essay',
          points: 2,
          content: extras.essay.content,
          sampleAnswer: extras.essay.sampleAnswer || '',
          explanation: extras.essay.sampleAnswer || '',
        },
      ]
    : [];

  return [...mcqPart, ...tfPart, ...shortPart, ...essayPart];
}

async function cleanStaleE2eExams() {
  const stale = await Exam.find({ title: /^E2E Công khai \d+/ }, { _id: 1 }).lean();
  if (stale.length === 0) return 0;
  const staleIds = stale.map((e) => e._id);
  await Submission.deleteMany({ examId: { $in: staleIds } });
  const del = await Exam.deleteMany({ _id: { $in: staleIds } });
  return del.deletedCount || 0;
}

async function ensureAdminAndTeachers(passHash) {
  let adminUser = await User.findOne({ email: 'admin@thpt.edu.vn' });
  if (!adminUser) {
    adminUser = await User.create({
      fullName: 'Quản trị viên Hệ thống',
      email: 'admin@thpt.edu.vn',
      passwordHash: passHash,
      role: 'admin',
      phone: '0900000001',
      school: 'Ban Quản trị Hệ thống hoctapzui',
    });
  }

  const baseTeacherSpecs = [
    { key: 'toan', fullName: 'Nguyễn Văn Hùng', email: 'giaovientoan@thpt.edu.vn', phone: '0912345001', school: 'Trường THPT Chu Văn An - Tổ Toán học' },
    { key: 'ly', fullName: 'Trần Thị Mai Lan', email: 'giaovienly@thpt.edu.vn', phone: '0912345002', school: 'Trường THPT Chu Văn An - Tổ Vật lý' },
    { key: 'hoa', fullName: 'Lê Hoàng Nam', email: 'giaovienhoa@thpt.edu.vn', phone: '0912345003', school: 'Trường THPT Chu Văn An - Tổ Hóa học' },
    { key: 'anh', fullName: 'Phạm Thu Hà', email: 'giaovienanh@thpt.edu.vn', phone: '0912345004', school: 'Trường THPT Chu Văn An - Tổ Tiếng Anh' },
    { key: 'su', fullName: 'Đỗ Thanh Thảo', email: 'giaoviensu@thpt.edu.vn', phone: '0912345005', school: 'Trường THPT Chu Văn An - Tổ Lịch sử & Địa lý' },
    ...NEW_TEACHER_SPECS,
  ];

  const teacherMap = {};
  for (const spec of baseTeacherSpecs) {
    let doc = await User.findOne({ email: spec.email });
    if (!doc) {
      doc = await User.create({
        fullName: spec.fullName,
        email: spec.email,
        passwordHash: passHash,
        role: 'teacher',
        phone: spec.phone,
        school: spec.school,
      });
    }
    teacherMap[spec.key] = doc;
  }

  return { adminUser, teacherMap };
}

async function ensureStudents(passHash) {
  const defaultClasses = ['10A1', '10A2', '11A1', '11B2', '12A1', '12D1', '10A3', '11A2', '12A2', '12B1'];
  for (let i = 1; i <= 20; i += 1) {
    await User.updateOne(
      { email: `hocsinh${i}@thpt.edu.vn`, className: '' },
      { $set: { className: defaultClasses[i % defaultClasses.length] } }
    );
  }

  for (let i = 0; i < EXTRA_STUDENT_NAMES.length; i += 1) {
    const num = 21 + i;
    const email = `hocsinh${num}@thpt.edu.vn`;
    const exists = await User.exists({ email });
    if (!exists) {
      await User.create({
        fullName: EXTRA_STUDENT_NAMES[i],
        email,
        passwordHash: passHash,
        role: 'student',
        phone: `0987654${String(200 + i)}`,
        className: defaultClasses[i % defaultClasses.length],
        school: STUDENT_SCHOOLS[i % STUDENT_SCHOOLS.length],
      });
    }
  }

  return User.find({ role: 'student' }).sort({ email: 1 });
}

async function ensureClasses({ teacherMap, students }) {
  const allClasses = await Class.find({});
  const classByCode = new Map(allClasses.map((c) => [c.joinCode, c]));

  for (let idx = 0; idx < EXTRA_CLASS_SPECS.length; idx += 1) {
    const spec = EXTRA_CLASS_SPECS[idx];
    const teacher = teacherMap[spec.teacherKey] || teacherMap.toan;
    const coTeacherIds = (spec.coKeys || [])
      .map((k) => teacherMap[k]?._id)
      .filter(Boolean);

    const start = (idx * 5) % Math.max(1, students.length - 12);
    const enrolledIds = students.slice(start, start + 14).map((s) => s._id);

    let cls = classByCode.get(spec.joinCode);
    if (!cls) {
      cls = await Class.create({
        name: spec.name,
        grade: spec.grade,
        subject: spec.subject,
        description: spec.description,
        joinCode: spec.joinCode,
        teacherId: teacher._id,
        coTeacherIds,
        students: enrolledIds,
      });
      classByCode.set(spec.joinCode, cls);
    } else {
      await Class.updateOne(
        { _id: cls._id },
        {
          $addToSet: {
            students: { $each: enrolledIds },
            coTeacherIds: { $each: coTeacherIds },
          },
        }
      );
      cls = await Class.findById(cls._id);
      classByCode.set(spec.joinCode, cls);
    }
  }

  return classByCode;
}

async function ensureExams({ adminUser, teacherMap, classByCode }) {
  // Make all existing approved exams available on the public catalog too
  await Exam.updateMany(
    { status: 'approved', isPublic: { $ne: true } },
    { $set: { isPublic: true, requireFullscreen: false } }
  );

  const createdOrUpdated = [];
  const now = Date.now();

  for (let i = 0; i < EXTRA_PUBLIC_EXAMS_SPECS.length; i += 1) {
    const spec = EXTRA_PUBLIC_EXAMS_SPECS[i];
    const teacher = teacherMap[spec.teacherKey] || teacherMap.toan;
    const cls = classByCode.get(spec.classCode);
    const questions = spec.flagship
      ? buildFlagshipQuestions(spec.subject)
      : pickSubjectQuestions(spec.subject, spec.grade, spec.count || 12, spec.offset || 0);

    let exam = await Exam.findOne({ title: spec.title });
    if (!exam) {
      exam = await Exam.create({
        title: spec.title,
        description: spec.description,
        subject: spec.subject,
        grade: spec.grade,
        teacherId: teacher._id,
        author: teacher._id,
        status: 'approved',
        isPublic: true,
        submittedForReviewAt: new Date(now - (40 + i) * 3600 * 1000),
        reviewedBy: adminUser._id,
        reviewedAt: new Date(now - (24 + i) * 3600 * 1000),
        classIds: cls ? [cls._id] : [],
        durationMinutes: spec.durationMinutes,
        maxAttempts: 5,
        maxTabSwitches: 5,
        shuffleQuestions: Boolean(!spec.flagship),
        shuffleOptions: true,
        allowReview: true,
        requireFullscreen: false,
        questions,
      });
    } else if (!exam.isPublic || exam.status !== 'approved') {
      exam.isPublic = true;
      exam.status = 'approved';
      exam.requireFullscreen = false;
      await exam.save();
    }

    // Stagger timestamps so newest 6 public exams on HomePage showcase 6 distinct subjects
    if (spec.flagship && spec.priorityOrder) {
      const flagshipTimes = new Date(now - spec.priorityOrder * 60 * 1000);
      await Exam.collection.updateOne(
        { _id: exam._id },
        { $set: { createdAt: flagshipTimes, updatedAt: flagshipTimes } }
      );
    } else {
      const practiceTime = new Date(now - (120 + i * 30) * 60 * 1000);
      await Exam.collection.updateOne(
        { _id: exam._id },
        { $set: { createdAt: practiceTime, updatedAt: practiceTime } }
      );
    }

    createdOrUpdated.push(exam);
  }

  for (let i = 0; i < EXTRA_PENDING_EXAMS_SPECS.length; i += 1) {
    const spec = EXTRA_PENDING_EXAMS_SPECS[i];
    const teacher = teacherMap[spec.teacherKey] || teacherMap.toan;
    const cls = classByCode.get(spec.classCode);
    const exists = await Exam.exists({ title: spec.title });
    if (!exists) {
      await Exam.create({
        title: spec.title,
        description: `Đề kiểm tra ${spec.subject} (${spec.grade}) đang chờ Quản trị viên thẩm định đưa lên Ngân hàng đề.`,
        subject: spec.subject,
        grade: spec.grade,
        teacherId: teacher._id,
        author: teacher._id,
        status: 'pending',
        isPublic: false,
        submittedForReviewAt: new Date(now - (i + 1) * 3600 * 1000),
        classIds: cls ? [cls._id] : [],
        durationMinutes: spec.durationMinutes,
        maxAttempts: 2,
        maxTabSwitches: 3,
        shuffleQuestions: true,
        shuffleOptions: true,
        allowReview: true,
        requireFullscreen: false,
        questions: pickSubjectQuestions(spec.subject, spec.grade, 10, 2),
      });
    }
  }

  return createdOrUpdated;
}

async function ensurePersonalBanksAndMaterials({ teacherMap, classByCode, students }) {
  const newTeacherSubjectMap = [
    { key: 'sinh', subject: 'Sinh học', file: 'Ngan-Hang-Sinh-Hoc-12.docx' },
    { key: 'van', subject: 'Ngữ văn', file: 'De-Cuong-Ngu-Van-THPT.docx' },
    { key: 'dia', subject: 'Địa lý', file: 'Bo-Cau-Hoi-Dia-Ly-THPT.xlsx' },
    { key: 'gdcd', subject: 'GDCD / KTPL', file: 'Tinh-Huong-KTPL-12.pdf' },
    { key: 'toan2', subject: 'Toán học', file: 'Chuyen-De-Oxyz-Toan12.docx' },
    { key: 'anh2', subject: 'Tiếng Anh', file: 'English-Grammar-Practice.xlsx' },
    { key: 'ly2', subject: 'Vật lý', file: 'Vat-Ly-Hat-Nhan-Dien.pdf' },
  ];

  let addedPersonal = 0;
  for (const cfg of newTeacherSubjectMap) {
    const teacher = teacherMap[cfg.key];
    if (!teacher) continue;
    const existingCount = await Question.countDocuments({
      scope: 'personal',
      ownerId: teacher._id,
    });
    if (existingCount >= 10) continue;

    const pool = SYSTEM_BANK_QUESTIONS.filter((q) => q.subject === cfg.subject).slice(0, 12);
    const docs = pool.map((q) => ({
      questionType: 'mcq',
      points: 1,
      content: q.content,
      options: q.options.map((o) => ({ key: o.key, text: o.text })),
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || '',
      subject: q.subject,
      grade: q.grade,
      topic: q.topic || cfg.subject,
      difficulty: q.difficulty || 'thong_hieu',
      tags: q.tags || [],
      scope: 'personal',
      ownerId: teacher._id,
      sourceType: 'docx',
      sourceFileName: cfg.file,
    }));
    if (docs.length > 0) {
      await Question.insertMany(docs);
      addedPersonal += docs.length;
    }
  }

  let addedMaterials = 0;
  for (let i = 0; i < EXTRA_MATERIAL_SPECS.length; i += 1) {
    const spec = EXTRA_MATERIAL_SPECS[i];
    const exists = await Material.exists({ title: spec.title });
    if (exists) continue;
    const teacher = teacherMap[spec.teacherKey] || teacherMap.toan;
    const cls = classByCode.get(spec.classCode);
    const readers = students.slice(i % 10, (i % 10) + 8);
    const completers = readers.slice(0, 5);

    await Material.create({
      title: spec.title,
      description: spec.description,
      grade: spec.grade,
      subject: spec.subject,
      materialType: spec.materialType,
      content: spec.content,
      teacherId: teacher._id,
      classIds: cls ? [cls._id] : [],
      readBy: readers.map((s) => ({ studentId: s._id, at: new Date(Date.now() - 3600 * 1000) })),
      completedBy: completers.map((s) => ({ studentId: s._id, at: new Date(Date.now() - 1800 * 1000) })),
    });
    addedMaterials += 1;
  }

  return { addedPersonal, addedMaterials };
}

function buildMixedAnswers(questions, ratio = 0.8) {
  const answers = {};
  const wrongPool = ['A', 'B', 'C', 'D'];
  questions.forEach((q, idx) => {
    const qId = String(q._id);
    const qType = q.questionType || 'mcq';
    const shouldBeCorrect = ((idx + 1) / Math.max(1, questions.length)) <= ratio;

    if (qType === 'mcq') {
      answers[qId] = shouldBeCorrect
        ? q.correctAnswer
        : wrongPool.find((k) => k !== q.correctAnswer) || 'A';
    } else if (qType === 'true_false') {
      const subAns = {};
      (q.subQuestions || []).forEach((sub, sIdx) => {
        subAns[sub.key] = shouldBeCorrect || sIdx < 2 ? Boolean(sub.isTrue) : !sub.isTrue;
      });
      answers[qId] = subAns;
    } else if (qType === 'short_answer') {
      answers[qId] = shouldBeCorrect ? q.correctText : '0';
    } else if (qType === 'essay') {
      answers[qId] = {
        text: q.sampleAnswer || 'Em trình bày nội dung trọng tâm theo đúng yêu cầu đề bài.',
        imageUrl: '',
      };
    }
  });
  return answers;
}

async function ensureSubmissionsAndNotifications({ adminUser, teacherMap, students }) {
  const publicExams = await Exam.find({ status: 'approved', isPublic: true });
  let addedSubmissions = 0;

  for (let eIdx = 0; eIdx < publicExams.length; eIdx += 1) {
    const exam = publicExams[eIdx];
    const existingSubCount = await Submission.countDocuments({
      examId: exam._id,
      status: { $ne: 'in_progress' },
    });
    if (existingSubCount >= 6) continue;

    const usedStudentIds = new Set(
      (await Submission.find({ examId: exam._id, studentId: { $ne: null } }).distinct('studentId')).map(
        String
      )
    );
    const availableStudents = students.filter((s) => !usedStudentIds.has(String(s._id)));
    const studentPickCount = Math.min(4, availableStudents.length);
    const guestPickCount = 2;

    const ratios = [0.92, 0.8, 0.72, 0.65, 0.85, 0.55];
    const hasEssay = (exam.questions || []).some((q) => (q.questionType || 'mcq') === 'essay');

    for (let sIdx = 0; sIdx < studentPickCount + guestPickCount; sIdx += 1) {
      const isGuest = sIdx >= studentPickCount;
      const ratio = ratios[(eIdx + sIdx) % ratios.length];
      const snapshot = buildAttemptSnapshot(exam);
      const answers = buildMixedAnswers(exam.questions, ratio);
      const manualGrades = {};
      if (hasEssay && sIdx % 2 === 0) {
        for (const q of exam.questions) {
          if (q.questionType === 'essay') {
            manualGrades[String(q._id)] = {
              points: ratio >= 0.8 ? q.points ?? 2 : 1.5,
              feedback: 'Bài làm trình bày rõ ràng, đúng ý chính.',
              gradedBy: exam.teacherId,
              gradedAt: new Date(),
            };
          }
        }
      }
      const gradeSummary = gradeSubmission(exam.questions, answers, manualGrades);
      const startedAt = new Date(Date.now() - (sIdx + 2) * 3600 * 1000);
      const durationSeconds = Math.max(180, Math.round((exam.durationMinutes || 20) * 35 * ratio));
      const submittedAt = new Date(startedAt.getTime() + durationSeconds * 1000);

      const guestProfile = GUEST_PROFILES[(eIdx + sIdx) % GUEST_PROFILES.length];
      const studentDoc = isGuest ? null : availableStudents[sIdx];

      await Submission.create({
        examId: exam._id,
        classId: exam.classIds?.[0] || null,
        studentId: studentDoc ? studentDoc._id : null,
        isGuest,
        guestInfo: isGuest
          ? guestProfile
          : {
              fullName: studentDoc.fullName,
              className: studentDoc.className || '12A1',
              school: studentDoc.school || 'Trường THPT Chu Văn An',
            },
        attemptNumber: 1,
        status: 'submitted',
        startedAt,
        effectiveDeadline: new Date(startedAt.getTime() + (exam.durationMinutes || 30) * 60 * 1000),
        submittedAt,
        durationSeconds,
        questionOrder: snapshot.questionOrder,
        optionOrders: snapshot.optionOrders,
        answers,
        flaggedQuestions: [],
        tabSwitchCount: sIdx % 3 === 0 ? 1 : 0,
        correctCount: gradeSummary.correctCount,
        totalQuestions: gradeSummary.totalQuestions,
        score: gradeSummary.score,
        gradingStatus: gradeSummary.gradingStatus,
        autoScore: gradeSummary.autoScore,
        maxScore: gradeSummary.maxScore,
        manualGrades,
      });
      addedSubmissions += 1;
    }
  }

  // Seed fresh notifications once
  const notifMarkerTitle = 'Bộ đề chuẩn THPT 2025 đã mở công khai đủ 9 môn';
  const hasNotif = await Notification.exists({ userId: adminUser._id, title: notifMarkerTitle });
  let addedNotifications = 0;

  if (!hasNotif) {
    const sampleNotifs = [
      {
        userId: adminUser._id,
        type: 'pending_review',
        title: notifMarkerTitle,
        message: 'Hệ thống đã cập nhật 36 đề công khai ở 9 môn THPT và 6 đề mới đang chờ thẩm định.',
        link: '/admin/pending',
      },
      ...Object.values(teacherMap).map((teacher) => ({
        userId: teacher._id,
        type: 'exam_approved',
        title: 'Đề thi công khai đã sẵn sàng trên hoctapzui',
        message: 'Học sinh và thí sinh tự do đã có thể truy cập làm bài và xem lời giải chi tiết.',
        link: '/teacher/exams',
      })),
      ...students.slice(0, 20).map((student) => ({
        userId: student._id,
        type: 'exam_published',
        title: 'Đã mở bộ đề ôn thi THPT 2025 đủ 9 môn học',
        message: 'Vào Kho đề công khai hoặc mục Bài kiểm tra để làm bài chuẩn định dạng mới.',
        link: '/public-exams',
      })),
    ];
    await Notification.insertMany(sampleNotifs);
    addedNotifications = sampleNotifs.length;
  }

  return { addedSubmissions, addedNotifications };
}

export async function seedRichDatabase({ cleanE2e = true } = {}) {
  const removedE2e = cleanE2e ? await cleanStaleE2eExams() : 0;
  const passHash = await bcrypt.hash('123456', 10);

  const { adminUser, teacherMap } = await ensureAdminAndTeachers(passHash);
  const students = await ensureStudents(passHash);
  const classByCode = await ensureClasses({ teacherMap, students });
  const bankSummary = await upsertSystemQuestionBank();
  const touchedExams = await ensureExams({ adminUser, teacherMap, classByCode });
  const { addedPersonal, addedMaterials } = await ensurePersonalBanksAndMaterials({
    teacherMap,
    classByCode,
    students,
  });
  const { addedSubmissions, addedNotifications } = await ensureSubmissionsAndNotifications({
    adminUser,
    teacherMap,
    students,
  });

  return {
    removedE2e,
    totalSystem: bankSummary.totalSystem,
    addedPersonal,
    addedMaterials,
    touchedExams: touchedExams.length,
    addedSubmissions,
    addedNotifications,
  };
}

const isCliEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCliEntry) {
  connectDB()
    .then(async () => {
      console.log('Đã kết nối cơ sở dữ liệu, bắt đầu đồng bộ và làm giàu dữ liệu...');
      const stats = await seedRichDatabase({ cleanE2e: true });
      console.log('Hoàn tất cập nhật dữ liệu:');
      console.log(`- Đã dọn dẹp đề E2E rác: ${stats.removedE2e}`);
      console.log(`- Câu hỏi chuẩn hệ thống (9 môn): ${stats.totalSystem}`);
      console.log(`- Câu hỏi cá nhân thêm mới: ${stats.addedPersonal}`);
      console.log(`- Tài liệu học tập thêm mới: ${stats.addedMaterials}`);
      console.log(`- Bộ đề công khai mới/đồng bộ: ${stats.touchedExams}`);
      console.log(`- Lượt nộp bài thêm mới (học sinh + khách): ${stats.addedSubmissions}`);
      console.log(`- Thông báo thêm mới: ${stats.addedNotifications}`);
    })
    .catch((err) => {
      console.error('Lỗi seedRichAtlas:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await disconnectDB();
    });
}

