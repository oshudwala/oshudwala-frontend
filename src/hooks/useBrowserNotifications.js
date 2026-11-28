import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { notificationApi } from '../services/api/notification.api';

const isNotificationSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/api\/v1\/?$/, '');

export const useBrowserNotifications = () => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [permission, setPermission] = useState(() =>
    isNotificationSupported() ? Notification.permission : 'unsupported'
  );

  const seenIdsRef = useRef(new Set());
  const socketRef = useRef(null);

  const requestPermission = useCallback(async () => {
    if (!isNotificationSupported()) return 'unsupported';
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      return result;
    } catch {
      return 'denied';
    }
  }, []);

  const showOsNotification = useCallback(
    (notif) => {
      if (!isNotificationSupported() || Notification.permission !== 'granted') return;

      try {
        const title = notif.title || 'Oshud Wala Update';
        const body = notif.desc || notif.body || notif.message || 'You have a new notification.';
        const link = notif.link || notif.data?.link;

        const osNotif = new Notification(title, {
          body,
          icon: '/logo-light.png',
          badge: '/logo-light.png',
          tag: String(notif.id || Date.now()),
          renotify: false,
        });

        osNotif.onclick = () => {
          window.focus();
          if (link) navigate(link);
          osNotif.close();
        };
      } catch (err) {
        console.warn('Browser notification error:', err);
      }
    },
    [navigate]
  );

  const syncUnreadCount = useCallback(async () => {
    if (!user || !isAuthenticated) return;
    try {
      const data = await notificationApi.getNotifications({}, user);
      const items = data?.items || [];
      const unread =
        typeof data?.unreadCount === 'number'
          ? data.unreadCount
          : items.filter((n) => !n.isRead && !n.readAt).length;

      items.forEach((n) => seenIdsRef.current.add(n.id));

      window.dispatchEvent(
        new CustomEvent('oshud_unread_count_updated', {
          detail: { count: unread, userId: user?.id || user?.userId },
        })
      );
    } catch {
      // Silent fallback
    }
  }, [user, isAuthenticated]);

  useEffect(() => {
    const userId = user?.id || user?.userId;
    if (!isAuthenticated || !userId) {
      seenIdsRef.current.clear();
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }

    // 1. Initial load sync (ekbar-i API call)
    syncUnreadCount();

    // 2. Real-time WebSocket connection (Zero polling)
    const socket = io(SOCKET_URL, {
      auth: { userId },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    socket.on('connect', () => {
      socket.emit('join_user_room', userId);
    });

    socket.on('new_notification', (notif) => {
      if (!notif || seenIdsRef.current.has(notif.id)) return;
      seenIdsRef.current.add(notif.id);

      // Instant Browser OS Popup
      showOsNotification(notif);

      // Instant Bell Badge & Dropdown sync
      syncUnreadCount();
      window.dispatchEvent(new CustomEvent('oshud_new_notification', { detail: notif }));
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, user, showOsNotification, syncUnreadCount]);

  return {
    permission,
    requestPermission,
    isSupported: isNotificationSupported(),
  };
};

export default useBrowserNotifications;