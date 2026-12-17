import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  FileText,
  Flame,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateTime } from '../lib/api';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout, notifications, unreadCount, refreshNotifications } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems = [
    { to: '/dashboard', label: 'Citizen Dashboard', icon: LayoutDashboard, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
    { to: '/report', label: 'Report an Issue', icon: PlusCircle, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
    { to: '/my-requests', label: 'My Requests', icon: FileText, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
    { to: '/map', label: 'City Issue Map', icon: MapPin, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
    { to: '/recurring', label: 'Recurring Hotspots', icon: Flame, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
    { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
    { to: '/authority', label: 'Authority Portal', icon: ShieldCheck, roles: ['AUTHORITY', 'ADMIN'] },
    { to: '/admin', label: 'Admin Console', icon: SlidersHorizontal, roles: ['ADMIN'] },
  ].filter((item) => !user || item.roles.includes(user.role));

  const handleMarkRead = async (id: number, fixtraceId: string | null) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
      await refreshNotifications();
    } catch {
      // ignore
    }
    setNotifOpen(false);
    if (fixtraceId) navigate(`/issues/${fixtraceId}`);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen bg-[#0B1020] text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#0D1426] lg:flex">
        <div className="flex h-16 items-center border-b border-slate-800/80 px-5">
          <Link to="/" className="focus:outline-none">
            <BrandLogo size="sm" showTagline />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#38BDF8]'
                      : 'border border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="rounded-full bg-[#F59E0B] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0B1020]">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {user && (
          <div className="border-t border-slate-800/80 p-4">
            <div className="rounded-xl border border-slate-800 bg-[#111827]/90 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="truncate text-sm font-semibold text-white">{user.fullName}</div>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    user.role === 'ADMIN'
                      ? 'bg-red-500/20 text-red-300'
                      : user.role === 'AUTHORITY'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-400">{user.email}</div>
              {user.department && (
                <div className="mt-1.5 truncate text-[11px] font-medium text-[#38BDF8]">
                  {user.department}
                </div>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-red-500/40 hover:text-red-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-800/80 bg-[#0B1020]/90 px-4 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <Link to="/">
                <BrandLogo size="sm" />
              </Link>
            </div>
            <div className="hidden items-center gap-2 text-xs text-slate-400 sm:flex">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
              <span>Persistent Infrastructure Memory Active</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <>
                <Link
                  to="/report"
                  className="hidden items-center gap-1.5 rounded-lg bg-[#38BDF8] px-3 py-1.5 text-xs font-semibold text-[#06101F] transition hover:brightness-110 sm:inline-flex"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Report Issue
                </Link>

                {/* Notification Bell Popover */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setNotifOpen((v) => !v)}
                    className="relative rounded-lg border border-slate-800 bg-[#111827] p-2 text-slate-300 transition hover:border-[#38BDF8]/40 hover:text-white"
                    aria-label="Notifications"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F59E0B] px-1 font-mono text-[10px] font-bold text-[#0B1020]">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-700/80 bg-[#111827] shadow-2xl sm:w-96">
                      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                        <span className="text-sm font-semibold text-white">Notifications</span>
                        <Link
                          to="/notifications"
                          onClick={() => setNotifOpen(false)}
                          className="text-xs font-medium text-[#38BDF8] hover:underline"
                        >
                          View all
                        </Link>
                      </div>
                      <div className="max-h-80 divide-y divide-slate-800/80 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-400">
                            No notifications yet.
                          </div>
                        ) : (
                          notifications.slice(0, 5).map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleMarkRead(n.id, n.fixtraceId)}
                              className={`block w-full px-4 py-3 text-left transition hover:bg-slate-800/60 ${
                                !n.isRead ? 'bg-[#38BDF8]/6' : ''
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-100">{n.title}</span>
                                {!n.isRead && (
                                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]" />
                                )}
                              </div>
                              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{n.message}</p>
                              <div className="mt-1.5 font-mono text-[10px] text-slate-500">
                                {formatDateTime(n.createdAt)}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login" className="ft-btn-secondary px-3 py-1.5 text-xs">
                  Log In
                </Link>
                <Link to="/signup" className="ft-btn-primary px-3 py-1.5 text-xs">
                  Sign Up
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* Main Workspace */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 flex-col bg-[#0D1426] p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-4">
              <BrandLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-[#38BDF8]/15 text-[#38BDF8]'
                          : 'text-slate-300 hover:bg-slate-800/60'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-slate-700 py-2.5 text-xs font-semibold text-slate-200 hover:border-red-500/40 hover:text-red-300"
              >
                <LogOut className="h-4 w-4" />
                Sign Out ({user.fullName})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
