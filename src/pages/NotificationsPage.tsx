import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateTime } from '../lib/api';

export const NotificationsPage: React.FC = () => {
  const { notifications, unreadCount, refreshNotifications } = useAuth();
  const navigate = useNavigate();

  const handleMarkAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await refreshNotifications();
  };

  const handleOpen = async (id: number, fixtraceId: string | null) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    await refreshNotifications();
    if (fixtraceId) navigate(`/issues/${fixtraceId}`);
  };

  return (
    <AppLayout>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#38BDF8]">
            Real-Time Event Center
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">Notifications</h1>
          <p className="mt-1 text-xs text-slate-400">
            Generated directly from backend lifecycle events: submissions, authority acceptance/rejection, repair proof uploads, verifications, and recurrence alerts.
          </p>
        </div>

        {unreadCount > 0 && (
          <button type="button" onClick={() => void handleMarkAllRead()} className="ft-btn-secondary text-xs">
            <CheckCheck className="h-4 w-4 text-[#38BDF8]" />
            Mark All Read ({unreadCount})
          </button>
        )}
      </div>

      <div className="ft-card divide-y divide-slate-800/80 overflow-hidden">
        {notifications.length === 0 ? (
          <div className="py-16 text-center">
            <Bell className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm text-slate-300">No notifications yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Updates will appear automatically whenever your issues change status.
            </p>
          </div>
        ) : (
          notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => void handleOpen(n.id, n.fixtraceId)}
              className={`flex w-full items-start justify-between gap-4 p-4 text-left transition hover:bg-slate-800/50 ${
                !n.isRead ? 'bg-[#38BDF8]/6' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />}
                  <span className="text-sm font-semibold text-white">{n.title}</span>
                  {n.fixtraceId && (
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-[#38BDF8]">
                      {n.fixtraceId}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{n.message}</p>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">
                {formatDateTime(n.createdAt)}
              </span>
            </button>
          ))
        )}
      </div>
    </AppLayout>
  );
};
