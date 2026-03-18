import { makeAutoObservable } from 'mobx';
import api from '../api/client';
import type { Notification, NotificationListResponse } from '../types/api';

class NotificationStore {
  notifications: Notification[] = [];
  unreadCount = 0;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  constructor() {
    makeAutoObservable(this);
  }

  setNotificationData(items: Notification[], unreadCount: number) {
    this.notifications = items;
    this.unreadCount = unreadCount;
  }

  setUnreadCount(count: number) {
    this.unreadCount = count;
  }

  setNotifications(items: Notification[]) {
    this.notifications = items;
  }

  fetchNotifications = async () => {
    try {
      const res = await api.get<NotificationListResponse>(
        '/notifications?page_size=10'
      );
      this.setNotificationData(res.data.items, res.data.unread_count);
    } catch {
      // silent
    }
  };

  markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      this.setUnreadCount(0);
      this.setNotifications(
        this.notifications.map((n) => ({
          ...n,
          is_read: true,
        }))
      );
    } catch {
      // silent
    }
  };

  startPolling = () => {
    void this.fetchNotifications();
    this.intervalId = setInterval(() => {
      void this.fetchNotifications();
    }, 30000);
  };

  stopPolling = () => {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  };
}

export const notificationStore = new NotificationStore();
