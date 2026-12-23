import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
let __oshudSharedSocket = null;
let __oshudSharedUserId = null;
let __oshudPushSyncedUserId = null;
let __oshudPushSyncPromise = null;

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const syncWebPushSubscriptionForUser = async (targetUserId, force = false) => {
  if (!targetUserId) return false;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }
  if (!force && __oshudPushSyncedUserId === targetUserId) {
    return true;
  }
  if (__oshudPushSyncPromise) {
    return __oshudPushSyncPromise;
  }

  __oshudPushSyncPromise = (async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;

      const publicKey = await notificationApi.getVapidPublicKey();
      if (!publicKey) return false;

      const expectedKey = urlBase64ToUint8Array(publicKey);
      let subscription = await registration.pushManager.getSubscription();

      if (subscription && subscription.options?.applicationServerKey) {
        const existingKey = new Uint8Array(subscription.options.applicationServerKey);
        const keyMatches =
          existingKey.length === expectedKey.length &&
          existingKey.every((byte, idx) => byte === expectedKey[idx]);
        if (!keyMatches) {
          await subscription.unsubscribe().catch(() => {});
          subscription = null;
        }
      }

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: expectedKey,
        });
      }

      if (subscription) {
        const subJson = typeof subscription.toJSON === 'function' ? subscription.toJSON() : subscription;
        await notificationApi.subscribeWebPush(subJson);
        __oshudPushSyncedUserId = targetUserId;
        return true;
      }
      return false;
    } catch (err) {
      console.warn('[WebPush] Subscription sync warning:', err?.message || err);
      return false;
    } finally {
      __oshudPushSyncPromise = null;
    }
  })();

  return __oshudPushSyncPromise;
};
import { useAuth } from '../context/AuthContext';
import { notificationApi } from '../services/api/notification.api';

const isNotificationSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

const getDevSocketUrl = () => {
  if (!import.meta.env.DEV) return null;
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL.replace(/\/api\/v1\/?$/, '');
  return 'http://localhost:8000';
};

// Instant on-screen popup (works on ANY page even if browser notification permission is off)
const showInstantWebPopup = (title, body, priority = 'INFO') => {
  if (typeof document === 'undefined') return;

  const existing = document.getElementById('oshud-live-push-toast');
  if (existing) existing.remove();

  const colors = {
    URGENT: '#dc2626',
    WARNING: '#d97706',
    INFO: '#059669',
  };
  const accent = colors[priority] || colors.INFO;

  const box = document.createElement('div');
  box.id = 'oshud-live-push-toast';
  box.style.cssText = `
    position: fixed; top: 20px; right: 20px; z-index: 99999;
    max-width: 360px; background: #ffffff; color: #111827;
    border-left: 5px solid ${accent}; border-radius: 10px;
    box-shadow: 0 12px 30px rgba(0,0,0,0.18); padding: 14px 16px;
    font-family: system-ui, -apple-system, sans-serif;
  `;

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:start;gap:10px;">
      <div>
        <div style="font-weight:700;font-size:14px;color:#111827;margin-bottom:4px;">${title}</div>
        <div style="font-size:13px;color:#4b5563;line-height:1.4;">${body}</div>
      </div>
      <button id="oshud-live-push-close" style="border:none;background:transparent;font-size:16px;cursor:pointer;color:#6b7280;">✕</button>
    </div>
  `;

  document.body.appendChild(box);

  const closeBtn = document.getElementById('oshud-live-push-close');
  if (closeBtn) closeBtn.onclick = () => box.remove();

  setTimeout(() => {
    if (box.parentNode) box.remove();
  }, 7000);
};

export const useBrowserNotifications = () => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [permission, setPermission] = useState(() =>
    isNotificationSupported() ? Notification.permission : 'unsupported'
  );

  const seenIdsRef = useRef(new Set());
  const socketRef = useRef(null);
  const initializedRef = useRef(false);

  const userId = user?.id || user?.userId || null;
  const userRole = user?.role?.name || user?.role || 'GUEST';

  const requestPermission = useCallback(async () => {
    if (!isNotificationSupported()) return 'unsupported';
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted' && userId) {
        await syncWebPushSubscriptionForUser(userId, true);
      }
      return result;
    } catch {
      return 'denied';
    }
  }, [userId]);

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

  const syncUnreadCount = useCallback(
    async (notifyNew = false) => {
      if (!userId || !isAuthenticated) return;
      try {
        const data = await notificationApi.getNotifications({}, user);
        const items = data?.items || [];
        const unread =
          typeof data?.unreadCount === 'number'
            ? data.unreadCount
            : items.filter((n) => !n.isRead && !n.readAt).length;

        if (notifyNew && initializedRef.current) {
          const freshUnread = items.filter(
            (n) => n?.id && !seenIdsRef.current.has(n.id) && !n.isRead && !n.readAt
          );
          freshUnread.slice(0, 3).forEach((notif) => {
            showInstantWebPopup(
              notif.title || 'New Notification',
              notif.body || notif.message || notif.desc || '',
              notif.priority === 'URGENT' ? 'URGENT' : 'INFO'
            );
            showOsNotification(notif);
            window.dispatchEvent(new CustomEvent('oshud_new_notification', { detail: notif }));
          });
        }

        items.forEach((n) => {
          if (n?.id) seenIdsRef.current.add(n.id);
        });
        initializedRef.current = true;

        window.dispatchEvent(
          new CustomEvent('oshud_unread_count_updated', {
            detail: { count: unread, userId },
          })
        );
      } catch {
        // Silent fallback
      }
    },
    [userId, isAuthenticated, user, showOsNotification]
  );

  useEffect(() => {
    if (!isAuthenticated || !userId) {
      seenIdsRef.current.clear();
      initializedRef.current = false;
      __oshudPushSyncedUserId = null;
      if (__oshudSharedSocket) {
        __oshudSharedSocket.disconnect();
        __oshudSharedSocket = null;
        __oshudSharedUserId = null;
      }
      return;
    }

    syncUnreadCount(false);
    if (isNotificationSupported() && Notification.permission === 'granted') {
      syncWebPushSubscriptionForUser(userId);
    }

    // Same-origin lightweight background sync (every 15s while tab is visible)
    const pollTimer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncUnreadCount(true);
      }
    }, 15000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncUnreadCount(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Optional Socket.io ONLY in local development (never exposes external socket URL in production)
    let devSocketCancelled = false;
    const devSocketUrl = getDevSocketUrl();
    if (devSocketUrl) {
      import('socket.io-client')
        .then(({ io }) => {
          if (devSocketCancelled) return;
          if (__oshudSharedSocket && __oshudSharedUserId === userId) return;
          if (__oshudSharedSocket) __oshudSharedSocket.disconnect();
          const socket = io(devSocketUrl, {
            auth: { userId, role: userRole },
            transports: ['polling', 'websocket'],
            withCredentials: true,
            reconnection: true,
            reconnectionAttempts: 5,
            reconnectionDelay: 2000,
          });
          __oshudSharedSocket = socket;
          __oshudSharedUserId = userId;
          socket.on('connect', () => {
            socket.emit('join_user_room', userId);
            socket.emit('join_role_room', userRole);
          });
          socket.on('new_notification', (notif) => {
            if (!notif || (notif.id && seenIdsRef.current.has(notif.id))) return;
            if (notif.id) seenIdsRef.current.add(notif.id);
            showInstantWebPopup(notif.title || 'New Notification', notif.body || notif.message || '', 'INFO');
            showOsNotification(notif);
            syncUnreadCount(false);
            window.dispatchEvent(new CustomEvent('oshud_new_notification', { detail: notif }));
          });
          socket.on('queue:updated', (payload) => {
            window.dispatchEvent(new CustomEvent('oshud_queue_updated', { detail: payload }));
          });
          socketRef.current = socket;
        })
        .catch(() => {});
    }

    return () => {
      devSocketCancelled = true;
      clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [isAuthenticated, userId, userRole, showOsNotification, syncUnreadCount]);

  return {
    permission,
    requestPermission,
    isSupported: isNotificationSupported(),
  };
};

export default useBrowserNotifications;