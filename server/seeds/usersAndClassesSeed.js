import { Class } from '../src/models/Class.js';
import { User } from '../src/models/User.js';

const STUDENT_NAMES = [
  'Nguyễn Minh Khôi',
  'Trần Ngọc Khánh Vy',
  'Lê Hoàng Phúc',
  'Phạm Thị Thu Phương',
  'Hoàng Đức Anh',
  'Vũ Thảo Linh',
  'Đặng Gia Huy',
  'Bùi Phương Nhi',
  'Đỗ Quang Minh',
  'Hồ Thị Ngọc Ánh',
  'Ngô Tuấn Kiệt',
  'Dương Bảo Trâm',
  'Lý Quốc Bảo',
  'Phan Mỹ Duyên',
  'Võ Thành Đạt',
  'Trịnh Hải Yến',
  'Bùi Gia Bảo',
  'Lê Khánh Linh',
  'Nguyễn Tấn Phát',
  'Đào Minh Thư',
];

export async function seedUsersAndClasses(commonPassHash) {
  const adminUser = await User.create({
    fullName: 'Quản trị viên Hệ thống',
    email: 'admin@thpt.edu.vn',
    passwordHash: commonPassHash,
    role: 'admin',
    phone: '0900000001',
    school: 'Ban Quản trị Hệ thống Học tập THPT',
  });

  const [teacherToan, teacherLy, teacherHoa, teacherAnh, teacherSu] = await User.create([
    {
      fullName: 'Nguyễn Văn Hùng',
      email: 'giaovientoan@thpt.edu.vn',
      passwordHash: commonPassHash,
      role: 'teacher',
      phone: '0912345001',
      school: 'Trường THPT Chu Văn An - Tổ trưởng Toán học',
    },
    {
      fullName: 'Trần Thị Mai Lan',
      email: 'giaovienly@thpt.edu.vn',
      passwordHash: commonPassHash,
      role: 'teacher',
      phone: '0912345002',
      school: 'Trường THPT Chu Văn An - Giáo viên Vật lý',
    },
    {
      fullName: 'Lê Hoàng Nam',
      email: 'giaovienhoa@thpt.edu.vn',
      passwordHash: commonPassHash,
      role: 'teacher',
      phone: '0912345003',
      school: 'Trường THPT Chu Văn An - Giáo viên Hóa học',
    },
    {
      fullName: 'Phạm Thu Hà',
      email: 'giaovienanh@thpt.edu.vn',
      passwordHash: commonPassHash,
      role: 'teacher',
      phone: '0912345004',
      school: 'Trường THPT Chu Văn An - Giáo viên Tiếng Anh',
    },
    {
      fullName: 'Đỗ Thanh Thảo',
      email: 'giaoviensu@thpt.edu.vn',
      passwordHash: commonPassHash,
      role: 'teacher',
      phone: '0912345005',
      school: 'Trường THPT Chu Văn An - Giáo viên Lịch sử & Địa lý',
    },
  ]);

  const teacherMap = {
    toan: teacherToan,
    ly: teacherLy,
    hoa: teacherHoa,
    anh: teacherAnh,
    su: teacherSu,
  };

  const students = await User.create(
    STUDENT_NAMES.map((fullName, idx) => ({
      fullName,
      email: `hocsinh${idx + 1}@thpt.edu.vn`,
      passwordHash: commonPassHash,
      role: 'student',
      phone: `0987654${String(100 + idx)}`,
      school: 'Trường THPT Chu Văn An',
    }))
  );

  const [cls10A1, cls10A2, cls11A1, cls11B2, cls12A1, cls12D1] = await Class.create([
    {
      name: '10A1',
      grade: 'Lớp 10',
      subject: 'Toán học',
      description: 'Lớp chọn Khối 10 ban Tự nhiên (Toán - Lý - Hóa)',
      joinCode: 'LP10A1',
      teacherId: teacherToan._id,
      coTeacherIds: [teacherLy._id, teacherHoa._id, teacherAnh._id, teacherSu._id],
      students: students.slice(0, 7).map((s) => s._id),
    },
    {
      name: '10A2',
      grade: 'Lớp 10',
      subject: 'Vật lý',
      description: 'Lớp 10A2 ôn luyện kiến thức cơ bản và nâng cao',
      joinCode: 'LP10A2',
      teacherId: teacherLy._id,
      coTeacherIds: [teacherToan._id, teacherHoa._id, teacherAnh._id, teacherSu._id],
      students: students.slice(4, 11).map((s) => s._id),
    },
    {
      name: '11A1',
      grade: 'Lớp 11',
      subject: 'Hóa học',
      description: 'Lớp 11A1 tăng cường Toán - Lý - Hóa',
      joinCode: 'LP11A1',
      teacherId: teacherHoa._id,
      coTeacherIds: [teacherToan._id, teacherLy._id, teacherAnh._id, teacherSu._id],
      students: students.slice(7, 14).map((s) => s._id),
    },
    {
      name: '11B2',
      grade: 'Lớp 11',
      subject: 'Tiếng Anh',
      description: 'Lớp 11B2 định hướng khối D và Ngoại ngữ',
      joinCode: 'LP11B2',
      teacherId: teacherAnh._id,
      coTeacherIds: [teacherToan._id, teacherLy._id, teacherHoa._id, teacherSu._id],
      students: students.slice(10, 17).map((s) => s._id),
    },
    {
      name: '12A1 - Luyện thi THPT',
      grade: 'Ôn thi Tốt nghiệp THPT',
      subject: 'Toán học',
      description: 'Lớp ôn luyện Tốt nghiệp THPT khối A & A1 (Toán - Lý - Hóa - Anh)',
      joinCode: 'THPT12',
      teacherId: teacherToan._id,
      coTeacherIds: [teacherLy._id, teacherHoa._id, teacherAnh._id, teacherSu._id],
      students: [...students.slice(0, 5), ...students.slice(15, 20)].map((s) => s._id),
    },
    {
      name: '12D1 - Khối D',
      grade: 'Lớp 12',
      subject: 'Lịch sử',
      description: 'Lớp 12D1 ôn thi Tốt nghiệp THPT khối D & KHXH (Toán - Văn - Anh - Sử - Địa - GDCD)',
      joinCode: 'KH12D1',
      teacherId: teacherSu._id,
      coTeacherIds: [teacherToan._id, teacherAnh._id],
      students: students.slice(12, 20).map((s) => s._id),
    },
  ]);

  const classMap = {
    '10A1': cls10A1,
    '10A2': cls10A2,
    '11A1': cls11A1,
    '11B2': cls11B2,
    '12A1': cls12A1,
    '12D1': cls12D1,
  };

  return { adminUser, teacherMap, students, classMap };
}

