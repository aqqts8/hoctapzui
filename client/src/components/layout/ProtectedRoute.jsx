import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function getHomeRouteForRole(role) {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'teacher') return '/teacher/classes';
  return '/student/classes';
}

export function resolvePostLoginRoute(role, fromLocation) {
  const home = getHomeRouteForRole(role);
  if (!fromLocation?.pathname) return home;
  const target = `${fromLocation.pathname}${fromLocation.search || ''}`;
  if (
    target.startsWith(`/${role}/`) ||
    target === '/profile' ||
    (role === 'student' && (target.startsWith('/exams/') || target === '/public-exams'))
  ) {
    return target;
  }
  return home;
}

export function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, initializing, user } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div
          role="status"
          className="rounded-lg border border-[#E2E8F0] bg-white px-6 py-4 text-sm text-[#475569]"
        >
          Đang tải thông tin tài khoản...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return <Navigate to={getHomeRouteForRole(user?.role)} replace />;
  }

  return children;
}
