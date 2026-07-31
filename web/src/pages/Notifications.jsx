import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../context/NotificationContext';
import { NotificationRow } from '../components/NotificationBell';
import { Button, Card, EmptyState, PageHeader, Spinner } from '../components/ui';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'read', label: 'Read' },
];

export function Notifications() {
  const { items, unreadCount, markRead, markAllRead, loading, connected, refresh } =
    useNotifications();
  const [filter, setFilter] = useState('all');
  const navigate = useNavigate();

  const visible = useMemo(() => {
    if (filter === 'unread') return items.filter((n) => !n.readAt);
    if (filter === 'read') return items.filter((n) => n.readAt);
    return items;
  }, [items, filter]);

  const handleNavigate = (notification) => {
    if (!notification.readAt) markRead(notification.id);
    if (notification.link) navigate(notification.link);
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={
          connected
            ? 'Connected — new notifications appear here the moment they are created.'
            : 'Reconnecting to the live channel…'
        }
        actions={
          <>
            <Button onClick={refresh}>Refresh</Button>
            <Button variant="primary" onClick={markAllRead} disabled={unreadCount === 0}>
              Mark all read
            </Button>
          </>
        }
      />

      <div className="mb-3 flex items-center gap-1.5">
        {FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-md px-2.5 py-1.5 text-[12.5px] font-medium transition ${
              filter === key
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
            {key === 'unread' && unreadCount > 0 && (
              <span className="ml-1.5 tabular-nums">{unreadCount}</span>
            )}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-6 w-6" />
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            title={filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}
            description="Assignments and background reminders addressed to you will show up here."
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((notification) => (
              <li key={notification.id}>
                <NotificationRow
                  notification={notification}
                  onMarkRead={markRead}
                  onNavigate={handleNavigate}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
