import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  BookOpenCheck,
  CheckCheck,
  ClipboardList,
  Database,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { notificationApi } from '../../api/notificationApi';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../utils/format';
import { getHomeRouteForRole } from './ProtectedRoute';

const TEACHER_NAV = [
  { to: '/teacher/classes', label: 'Lớp học', icon: GraduationCap },
  { to: '/teacher/materials', label: 'Tài liệu học tập', icon: BookOpen },
  { to: '/teacher/exams', label: 'Đề của tôi', icon: ClipboardList },
  { to: '/teacher/question-bank', label: 'Ngân hàng đề', icon: Database },
  { to: '/profile', label: 'Hồ sơ cá nhân', icon: UserCircle },
];

const STUDENT_NAV = [
  { to: '/student/classes', label: 'Lớp học', icon: GraduationCap },
  { to: '/student/materials', label: 'Tài liệu học tập', icon: BookOpen },
  { to: '/student/exams', label: 'Bài kiểm tra', icon: ClipboardList },
  { to: '/profile', label: 'Hồ sơ cá nhân', icon: UserCircle },
];

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { to: '/admin/pending', label: 'Đề chờ duyệt', icon: ShieldCheck },
  { to: '/admin/bank', label: 'Quản lý Ngân hàng đề', icon: Database },
  { to: '/admin/users', label: 'Người dùng', icon: Users },
  { to: '/admin/classes', label: 'Lớp học', icon: GraduationCap },
  { to: '/profile', label: 'Hồ sơ cá nhân', icon: UserCircle },
];

const NOTIFICATION_POLL_MS = 30000;

export function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifMarkingAll, setNotifMarkingAll] = useState(false);

  const notifContainerRef = useRef(null);

  const navItems =
    user?.role === 'admin'
      ? ADMIN_NAV
      : user?.role === 'teacher'
        ? TEACHER_NAV
        : STUDENT_NAV;
  const roleLabel =
    user?.role === 'admin'
      ? 'Quản trị viên'
      : user?.role === 'teacher'
        ? 'Giáo viên'
        : 'Học sinh';
  const roleClasses =
    user?.role === 'admin'
      ? 'border-amber-200 bg-amber-50 text-[#D97706]'
      : user?.role === 'teacher'
        ? 'border-[#C7DBFF] bg-[#EEF4FF] text-[#1E6BF1]'
        : 'border-green-200 bg-green-50 text-[#16A34A]';

  const fetchNotifications = useCallback(async ({ showLoading = false } = {}) => {
    if (!user) return;
    if (showLoading) setNotifLoading(true);
    try {
      const data = await notificationApi.getAll();
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      setNotifications(list);
      const count =
        typeof data?.unreadCount === 'number'
          ? data.unreadCount
          : list.filter((item) => !item.isRead).length;
      setUnreadCount(count);
    } catch {
      // Ignore background notification polling errors to avoid disrupting active work
    } finally {
      if (showLoading) setNotifLoading(false);
    }
  }, [user]);

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return undefined;
    fetchNotifications();
    const timer = setInterval(() => {
      fetchNotifications();
    }, NOTIFICATION_POLL_MS);
    return () => clearInterval(timer);
  }, [user, fetchNotifications]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  useEffect(() => {
    if (!notifOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [notifOpen]);

  const handleToggleNotif = () => {
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (nextOpen) {
      fetchNotifications({ showLoading: notifications.length === 0 });
    }
  };

  const handleClickNotification = async (item) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        const res = await notificationApi.markRead(item._id);
        if (typeof res?.unreadCount === 'number') {
          setUnreadCount(res.unreadCount);
        }
      } catch {
        // Ignore silent failure
      }
    }
    setNotifOpen(false);
    if (item.link) {
      if (/^https?:\/\//i.test(item.link)) {
        window.location.assign(item.link);
      } else {
        navigate(item.link);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || notifMarkingAll) return;
    setNotifMarkingAll(true);
    try {
      await notificationApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore silent failure
    } finally {
      setNotifMarkingAll(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0F172A] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#1E6BF1] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Chuyển tới nội dung chính
      </a>

      <header className="sticky top-0 z-30 h-14 border-b border-[#E5EAF2] bg-white">
        <div className="flex h-full items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
              aria-expanded={mobileOpen}
              className="rounded-lg border border-[#E5EAF2] p-1.5 text-[#475569] hover:bg-[#F4F7FC] md:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link
              to={getHomeRouteForRole(user?.role)}
              className="flex items-center gap-2.5 font-bold text-[#0F172A] truncate"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1E6BF1] text-white shadow-xs">
                <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="truncate text-sm sm:text-base tracking-tight">hoctapzui</span>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notification Bell */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={handleToggleNotif}
                aria-label="Thông báo"
                aria-expanded={notifOpen}
                aria-haspopup="true"
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50 hover:text-[#0F172A]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-[1.125rem] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-semibold leading-4 text-white tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Danh sách thông báo"
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg border border-[#E2E8F0] bg-white shadow-lg z-50"
                >
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">Thông báo</span>
                      {unreadCount > 0 && (
                        <span className="rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#1E6BF1] tabular-nums">
                          {unreadCount} mới
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      disabled={unreadCount === 0 || notifMarkingAll}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1E6BF1] hover:underline disabled:cursor-not-allowed disabled:text-[#94A3B8] disabled:no-underline"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Đánh dấu tất cả đã đọc</span>
                    </button>
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-[#E2E8F0]">
                    {notifLoading ? (
                      <div className="px-4 py-6 text-center text-xs text-[#64748B]">
                        Đang tải thông báo...
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-[#64748B]">
                        Chưa có thông báo nào.
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item._id}
                          type="button"
                          onClick={() => handleClickNotification(item)}
                          className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                            item.isRead ? 'bg-white' : 'bg-[#EEF4FF]/40'
                          }`}
                        >
                          <span
                            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                              item.isRead ? 'bg-transparent' : 'bg-[#1E6BF1]'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-xs ${
                                item.isRead
                                  ? 'font-medium text-[#0F172A]'
                                  : 'font-semibold text-[#0F172A]'
                              }`}
                            >
                              {item.title}
                            </p>
                            {item.message && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-[#475569]">
                                {item.message}
                              </p>
                            )}
                            <p className="mt-1 text-[11px] text-[#64748B]">
                              {formatDateTime(item.createdAt)}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <span
              className={`hidden sm:inline-flex shrink-0 items-center whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${roleClasses}`}
            >
              {roleLabel}
            </span>
            <Link
              to="/profile"
              className="hidden sm:inline-block max-w-[180px] truncate text-sm font-medium text-[#0F172A] hover:text-[#1E6BF1]"
              title={user?.fullName}
            >
              {user?.fullName}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#475569] hover:bg-slate-50 hover:text-[#0F172A]"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-w-0">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Điều hướng chính"
          className="hidden md:flex md:w-56 md:shrink-0 md:flex-col border-r border-[#E5EAF2] bg-white"
        >
          <nav className="flex-1 space-y-1 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#EEF4FF] text-[#1E6BF1] font-semibold'
                        : 'text-[#475569] hover:bg-[#F4F7FC] hover:text-[#0F172A]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
          <div className="border-t border-[#EEF2F7] p-3 text-xs text-[#475569]">
            <p className="font-medium text-[#0F172A] truncate">{user?.fullName}</p>
            <p className="truncate">{user?.email}</p>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside
              aria-label="Điều hướng di động"
              className="relative z-50 flex w-64 max-w-[80vw] flex-col border-r border-[#E2E8F0] bg-white"
            >
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${roleClasses}`}>
                  {roleLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Đóng menu"
                  className="rounded p-1 text-[#475569] hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                          isActive
                            ? 'bg-[#EEF4FF] text-[#1E6BF1] font-semibold'
                            : 'text-[#475569] hover:bg-[#F4F7FC] hover:text-[#0F172A]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main id="main-content" className="flex-1 min-w-0">
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
