import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute } from './components/layout/ProtectedRoute';

const lazyNamed = (loader, exportName) =>
  lazy(() => loader().then((mod) => ({ default: mod[exportName] })));

const LoginPage = lazyNamed(() => import('./pages/auth/LoginPage'), 'LoginPage');
const RegisterPage = lazyNamed(() => import('./pages/auth/RegisterPage'), 'RegisterPage');
const ForgotPasswordPage = lazyNamed(() => import('./pages/auth/ForgotPasswordPage'), 'ForgotPasswordPage');
const ResetPasswordPage = lazyNamed(() => import('./pages/auth/ResetPasswordPage'), 'ResetPasswordPage');
const CompleteGoogleProfilePage = lazyNamed(
  () => import('./pages/auth/CompleteGoogleProfilePage'),
  'CompleteGoogleProfilePage'
);
const ProfilePage = lazyNamed(() => import('./pages/shared/ProfilePage'), 'ProfilePage');
const TeacherClassesPage = lazyNamed(() => import('./pages/teacher/TeacherClassesPage'), 'TeacherClassesPage');
const TeacherClassDetailPage = lazyNamed(() => import('./pages/teacher/TeacherClassDetailPage'), 'TeacherClassDetailPage');
const TeacherExamsPage = lazyNamed(() => import('./pages/teacher/TeacherExamsPage'), 'TeacherExamsPage');
const TeacherExamEditorPage = lazyNamed(() => import('./pages/teacher/TeacherExamEditorPage'), 'TeacherExamEditorPage');
const TeacherExamResultsPage = lazyNamed(() => import('./pages/teacher/TeacherExamResultsPage'), 'TeacherExamResultsPage');
const TeacherQuestionBankPage = lazyNamed(() => import('./pages/teacher/TeacherQuestionBankPage'), 'TeacherQuestionBankPage');
const TeacherMaterialsPage = lazyNamed(() => import('./pages/teacher/TeacherMaterialsPage'), 'TeacherMaterialsPage');
const StudentClassesPage = lazyNamed(() => import('./pages/student/StudentClassesPage'), 'StudentClassesPage');
const StudentClassDetailPage = lazyNamed(() => import('./pages/student/StudentClassDetailPage'), 'StudentClassDetailPage');
const StudentExamsPage = lazyNamed(() => import('./pages/student/StudentExamsPage'), 'StudentExamsPage');
const StudentMaterialsPage = lazyNamed(() => import('./pages/student/StudentMaterialsPage'), 'StudentMaterialsPage');
const StudentMaterialDetailPage = lazyNamed(() => import('./pages/student/StudentMaterialDetailPage'), 'StudentMaterialDetailPage');
const ExamTakingPage = lazyNamed(() => import('./pages/student/ExamTakingPage'), 'ExamTakingPage');
const AttemptResultPage = lazyNamed(() => import('./pages/student/AttemptResultPage'), 'AttemptResultPage');
const AdminDashboardPage = lazyNamed(() => import('./pages/admin/AdminDashboardPage'), 'AdminDashboardPage');
const AdminPendingExamsPage = lazyNamed(() => import('./pages/admin/AdminPendingExamsPage'), 'AdminPendingExamsPage');
const AdminExamReviewPage = lazyNamed(() => import('./pages/admin/AdminExamReviewPage'), 'AdminExamReviewPage');
const AdminBankManagePage = lazyNamed(() => import('./pages/admin/AdminBankManagePage'), 'AdminBankManagePage');
const AdminUsersPage = lazyNamed(() => import('./pages/admin/AdminUsersPage'), 'AdminUsersPage');
const AdminClassesPage = lazyNamed(() => import('./pages/admin/AdminClassesPage'), 'AdminClassesPage');
const HomePage = lazyNamed(() => import('./pages/public/HomePage'), 'HomePage');
const PublicExamsPage = lazyNamed(() => import('./pages/public/PublicExamsPage'), 'PublicExamsPage');

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-[#475569]">
      Đang tải...
    </div>
  );
}

function OptionalAuthShell({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <PageFallback />;
  if (isAuthenticated) return <AppLayout>{children}</AppLayout>;
  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0F172A]">
      <header className="sticky top-0 z-20 border-b border-[#E5EAF2] bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link to="/" className="text-sm font-semibold text-[#0F172A]">
            hoctapzui
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/public-exams"
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#1E6BF1] hover:bg-[#EEF4FF]"
            >
              Kho đề công khai
            </Link>
            <Link
              to="/login"
              className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-slate-50"
            >
              Đăng nhập
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Suspense fallback={<PageFallback />}>
            <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/complete-profile" element={<CompleteGoogleProfilePage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/public-exams" element={<PublicExamsPage />} />
            <Route path="/exams/:id/take" element={<ExamTakingPage />} />
            <Route
              path="/attempts/:attemptId/result"
              element={
                <OptionalAuthShell>
                  <AttemptResultPage />
                </OptionalAuthShell>
              }
            />

            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={['teacher', 'student', 'admin']}>
                  <AppLayout>
                    <ProfilePage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />

            {/* Admin Routes */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppLayout>
                    <AdminDashboardPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/pending"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppLayout>
                    <AdminPendingExamsPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/bank"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppLayout>
                    <AdminBankManagePage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/exams/:id"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppLayout>
                    <AdminExamReviewPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppLayout>
                    <AdminUsersPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/classes"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppLayout>
                    <AdminClassesPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />

            {/* Teacher Routes */}
            <Route
              path="/teacher/classes"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <AppLayout>
                    <TeacherClassesPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/classes/:id"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <AppLayout>
                    <TeacherClassDetailPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/exams"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <AppLayout>
                    <TeacherExamsPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/exams/new"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <AppLayout>
                    <TeacherExamEditorPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/exams/:id/edit"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <AppLayout>
                    <TeacherExamEditorPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/exams/:id/results"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <AppLayout>
                    <TeacherExamResultsPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/question-bank"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <AppLayout>
                    <TeacherQuestionBankPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/materials"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <AppLayout>
                    <TeacherMaterialsPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />

            {/* Student Routes */}
            <Route
              path="/student/classes"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <AppLayout>
                    <StudentClassesPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/classes/:id"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <AppLayout>
                    <StudentClassDetailPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/exams"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <AppLayout>
                    <StudentExamsPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/materials"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <AppLayout>
                    <StudentMaterialsPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/materials/:id"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <AppLayout>
                    <StudentMaterialDetailPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/exams/:id/take"
              element={<ExamTakingPage />}
            />
            <Route
              path="/student/attempts/:attemptId/result"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <AppLayout>
                    <AttemptResultPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />

            <Route path="/" element={<HomePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
