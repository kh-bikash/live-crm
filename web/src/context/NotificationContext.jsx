import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, getToken } from '../lib/api';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

/**
 * Owns the socket connection and the notification cache.
 *
 * The socket authenticates with the same JWT the REST API uses and the server
 * puts it in a room keyed by user id, so this client only ever hears about its
 * own notifications.
 */
export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const socketRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast) => {
      const id = toast.id ?? crypto.randomUUID();
      setToasts((current) => [...current, { ...toast, id }]);
      setTimeout(() => dismissToast(id), toast.duration ?? 6000);
    },
    [dismissToast],
  );

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await api.notifications({ limit: 50 });
      setItems(data.items);
      setUnreadCount(data.unreadCount);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }
    refresh();
  }, [user, refresh]);

  // Socket lifecycle is tied to the signed-in user.
  useEffect(() => {
    if (!user) return undefined;

    const socket = io(import.meta.env.VITE_API_URL ?? undefined, {
      auth: { token: getToken() },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('notification:new', ({ notification, unreadCount }) => {
      setItems((current) =>
        current.some((n) => n.id === notification.id) ? current : [notification, ...current],
      );
      setUnreadCount(unreadCount);
      pushToast({ id: notification.id, notification });
    });

    // Emitted to the whole user room so other open tabs stay in sync.
    socket.on('notification:read', ({ id, unreadCount }) => {
      setItems((current) =>
        current.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)),
      );
      setUnreadCount(unreadCount);
    });

    socket.on('notification:read-all', () => {
      const now = new Date().toISOString();
      setItems((current) => current.map((n) => (n.readAt ? n : { ...n, readAt: now })));
      setUnreadCount(0);
    });

    return () => {
      socket.close();
      socketRef.current = null;
      setConnected(false);
    };
  }, [user, pushToast]);

  // Optimistic local update; the socket event confirms and syncs other tabs.
  const markRead = useCallback(async (id) => {
    setItems((current) =>
      current.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)),
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    const { unreadCount } = await api.markRead(id);
    setUnreadCount(unreadCount);
  }, []);

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString();
    setItems((current) => current.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    setUnreadCount(0);
    await api.markAllRead();
  }, []);

  const value = useMemo(
    () => ({
      items,
      unreadCount,
      connected,
      loading,
      toasts,
      refresh,
      markRead,
      markAllRead,
      pushToast,
      dismissToast,
    }),
    [items, unreadCount, connected, loading, toasts, refresh, markRead, markAllRead, pushToast, dismissToast],
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
};
