import { NotificationItem } from '../types';

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

const preferenceKey = (userId: string) => `trainluna.browserNotifications.${userId}`;

export const getBrowserNotificationPermission = (): BrowserNotificationPermission => {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
};

export const isBrowserNotificationEnabled = (userId: string) => {
  if (!userId || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(preferenceKey(userId)) === 'true';
  } catch (error) {
    console.error('Unable to read browser notification preference:', error);
    return false;
  }
};

export const setBrowserNotificationEnabled = (userId: string, enabled: boolean) => {
  if (!userId || typeof window === 'undefined') {
    throw new Error('Sign in before changing browser notification preferences.');
  }
  window.localStorage.setItem(preferenceKey(userId), String(enabled));
};

export const showBrowserNotification = (userId: string, item: NotificationItem) => {
  if (!isBrowserNotificationEnabled(userId) || getBrowserNotificationPermission() !== 'granted') return;

  const notification = new Notification(item.title, {
    body: item.message,
    tag: item.id
  });
  notification.onclick = () => {
    window.focus();
    if (item.actionUrl) {
      try {
        const destination = new URL(item.actionUrl, window.location.origin);
        if (destination.origin !== window.location.origin) {
          console.error('Ignoring browser notification action URL outside Trainluna.');
          notification.close();
          return;
        }
        window.location.assign(destination.href);
      } catch (error) {
        console.error('Unable to open browser notification action URL:', error);
      }
    }
    notification.close();
  };
};
