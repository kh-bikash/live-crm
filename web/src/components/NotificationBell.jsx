import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useNotifications } from '../context/NotificationContext';
import { relativeTime } from '../lib/format';
import { IconBell } from './icons';
import { Spinner } from './ui';

const TYPE_DOT = {
  ASSIGNMENT_CREATED: 'bg-accent-600',
  ASSIGNMENT_ROLE_CHANGED: 'bg-amber-500',
  ASSIGNMENT_REMOVED: 'bg-red-500',
  FOLLOW_UP_REMINDER: 'bg-emerald-500',
  DIGEST: 'bg-slate-400',
};

export function NotificationRow({ notification, onMarkRead, onNavigate, compact = false }) {
  const unread = !notification.readAt;

  return (
    <div
      className={`group flex gap-3 px-4 ${compact ? 'py-3' : 'py-3.5'} ${
        unread ? 'bg-accent-50/40' : 'bg-white'
      }`}
    >
      <span
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
          unread ? TYPE_DOT[notification.type] ?? 'bg-slate-400' : 'bg-slate-200'
        }`}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onNavigate?.(notification)}
          disabled={!notification.link}
          className={`block w-full text-left ${notification.link ? 'cursor-pointer' : 'cursor-default'}`}
        >
          <p
            className={`truncate text-[13px] ${
              unread ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
            }`}
          >
            {notification.title}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-slate-500">
            {notification.body}
          </p>
        </button>
        <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-slate-400">
          <span>{relativeTime(notification.createdAt)}</span>
          <span aria-hidden="true">·</span>
          <span>{notification.actor ? notification.actor.name : 'System'}</span>
          {unread && (
            <button
              type="button"
              onClick={() => onMarkRead(notification.id)}
              className="ml-auto rounded px-1.5 py-0.5 font-medium text-accent-600 opacity-0 transition hover:bg-accent-50 focus-visible:opacity-100 group-hover:opacity-100"
            >
              Mark read
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function NotificationBell() {
  const { items, unreadCount, markRead, markAllRead, connected, loading } = useNotifications();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const recent = items.slice(0, 8);

  const handleNavigate = (notification) => {
    if (!notification.readAt) markRead(notification.id);
    setOpen(false);
    if (notification.link) navigate(notification.link);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        className="relative flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 transition hover:bg-slate-50"
      >
        <IconBell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-600 px-1 text-[10.5px] font-semibold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[380px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-pop animate-slide-in">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] font-semibold text-slate-900">Notifications</h3>
              <span
                title={connected ? 'Live connection active' : 'Reconnecting…'}
                className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-300'}`}
              />
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-[12px] font-medium text-accent-600 hover:text-accent-700"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto">
            {loading && (
              <div className="flex items-center justify-center py-8">
                <Spinner />
              </div>
            )}
            {!loading && recent.length === 0 && (
              <p className="px-4 py-8 text-center text-[13px] text-slate-500">
                No notifications yet.
              </p>
            )}
            {recent.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                onMarkRead={markRead}
                onNavigate={handleNavigate}
                compact
              />
            ))}
          </div>

          <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-[12.5px] font-medium text-accent-600 hover:text-accent-700"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function ToastStack() {
  const { toasts, dismissToast, markRead } = useNotifications();
  const navigate = useNavigate();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-[350px] flex-col gap-2">
      {toasts.map(({ id, notification }) => (
        <div
          key={id}
          className="pointer-events-auto overflow-hidden rounded-lg border border-slate-200 bg-white shadow-pop animate-slide-in"
        >
          <div className="flex items-start gap-3 p-3.5">
            <span
              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                TYPE_DOT[notification.type] ?? 'bg-slate-400'
              }`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-slate-900">{notification.title}</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-slate-600">{notification.body}</p>
              {notification.link && (
                <button
                  type="button"
                  onClick={() => {
                    markRead(notification.id);
                    dismissToast(id);
                    navigate(notification.link);
                  }}
                  className="mt-2 text-[12px] font-medium text-accent-600 hover:text-accent-700"
                >
                  Open record →
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(id)}
              aria-label="Dismiss"
              className="rounded p-1 text-slate-400 transition hover:bg-slate-100"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
