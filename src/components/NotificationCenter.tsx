import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, ChevronDown, Sparkles, DollarSign, Award, AlertCircle, Info, X, Settings } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NotificationItem } from '../types';
import { supabase } from '../lib/supabase';
import {
  BrowserNotificationPermission,
  getBrowserNotificationPermission,
  isBrowserNotificationEnabled,
  setBrowserNotificationEnabled
} from '../lib/browserNotifications';

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  onActionClick?: (item: NotificationItem) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({ isOpen, onClose, onActionClick }) => {
  const { notifications, markNotificationRead, markAllNotificationsRead, dismissNotification, role, testerProfile, clientProfile } = useApp();
  const currentUserId = role === 'client' ? clientProfile.id : testerProfile.id;
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [showPreferences, setShowPreferences] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState({ in_app_enabled: true, email_enabled: true });
  const [preferencesStatus, setPreferencesStatus] = useState<'idle' | 'loading' | 'saving' | 'saved' | 'error'>('idle');
  const [preferencesError, setPreferencesError] = useState('');
  const [browserPermission, setBrowserPermission] = useState<BrowserNotificationPermission>(getBrowserNotificationPermission);
  const [browserNotificationsEnabled, setBrowserNotificationsEnabled] = useState(() => isBrowserNotificationEnabled(currentUserId));
  const [browserNotificationMessage, setBrowserNotificationMessage] = useState('');

  useEffect(() => {
    setBrowserPermission(getBrowserNotificationPermission());
    setBrowserNotificationsEnabled(isBrowserNotificationEnabled(currentUserId));
    setBrowserNotificationMessage('');
  }, [currentUserId, isOpen, showPreferences]);

  useEffect(() => {
    if (!isOpen || !showPreferences) return;
    let active = true;

    const loadPreferences = async () => {
      if (!supabase) {
        setPreferencesStatus('error');
        setPreferencesError('Notification preferences require a configured account.');
        return;
      }

      setPreferencesStatus('loading');
      setPreferencesError('');
      try {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!userData.user) throw new Error('Sign in to manage notification preferences.');

        const { data, error } = await supabase
          .from('marketplace_notification_preferences')
          .select('in_app_enabled, email_enabled')
          .eq('user_id', userData.user.id)
          .maybeSingle();
        if (error) throw error;

        if (active) {
          setNotificationPreferences({
            in_app_enabled: data?.in_app_enabled ?? true,
            email_enabled: data?.email_enabled ?? true
          });
          setPreferencesStatus('idle');
        }
      } catch (error) {
        console.error('Unable to load marketplace notification preferences:', error);
        if (active) {
          setPreferencesStatus('error');
          setPreferencesError(error instanceof Error ? error.message : 'Unable to load notification preferences.');
        }
      }
    };

    void loadPreferences();
    return () => {
      active = false;
    };
  }, [isOpen, showPreferences]);

  const updatePreference = async (key: 'in_app_enabled' | 'email_enabled', value: boolean) => {
    if (!supabase) return;
    setPreferencesStatus('saving');
    setPreferencesError('');
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error('Sign in to manage notification preferences.');

      const nextPreferences = { ...notificationPreferences, [key]: value };
      const { error } = await supabase
        .from('marketplace_notification_preferences')
        .upsert({ user_id: userData.user.id, ...nextPreferences, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;

      setNotificationPreferences(nextPreferences);
      setPreferencesStatus('saved');
    } catch (error) {
      console.error('Unable to save marketplace notification preferences:', error);
      setPreferencesStatus('error');
      setPreferencesError(error instanceof Error ? error.message : 'Unable to save notification preferences.');
    }
  };

  const requestBrowserNotifications = async () => {
    setBrowserNotificationMessage('');
    if (!currentUserId) {
      setBrowserNotificationMessage('Sign in before enabling browser notifications.');
      return;
    }
    if (browserPermission === 'unsupported') {
      setBrowserNotificationMessage('This browser does not support desktop notifications.');
      return;
    }
    if (browserPermission === 'denied') {
      setBrowserNotificationMessage('Notifications are blocked. Allow them for Trainluna in your browser settings.');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setBrowserPermission(permission);
      if (permission !== 'granted') {
        setBrowserNotificationMessage('Browser permission was not granted.');
        return;
      }

      setBrowserNotificationEnabled(currentUserId, true);
      setBrowserNotificationsEnabled(true);
      setBrowserNotificationMessage('Enabled on this browser while Trainluna is open.');
    } catch (error) {
      console.error('Unable to request browser notification permission:', error);
      setBrowserNotificationMessage(error instanceof Error ? error.message : 'Browser notifications could not be enabled.');
    }
  };

  const toggleBrowserNotifications = (enabled: boolean) => {
    try {
      setBrowserNotificationEnabled(currentUserId, enabled);
      setBrowserNotificationsEnabled(enabled);
      setBrowserNotificationMessage(enabled ? 'Enabled on this browser while Trainluna is open.' : 'Browser notifications are paused on this browser.');
    } catch (error) {
      console.error('Unable to update browser notification preference:', error);
      setBrowserNotificationMessage(error instanceof Error ? error.message : 'Browser notification preferences could not be saved.');
    }
  };

  if (!isOpen) return null;

  const userNotifications = notifications.filter(n => n.userId === currentUserId || n.targetRole === role || n.targetRole === 'tester');
  const filteredList = userNotifications.filter(n => (filter === 'unread' ? !n.read : true));
  const unreadCount = userNotifications.filter(n => !n.read).length;

  const getIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'earning':
        return <DollarSign className="h-4 w-4 text-emerald-700" />;
      case 'invite':
        return <Sparkles className="h-4 w-4 text-amber-600" />;
      case 'approval':
        return <Award className="h-4 w-4 text-sky-700" />;
      case 'revision':
        return <AlertCircle className="h-4 w-4 text-rose-600" />;
      case 'payout':
        return <DollarSign className="h-4 w-4 text-violet-700" />;
      default:
        return <Info className="h-4 w-4 text-slate-600" />;
    }
  };

  return (
    <div
      role="region"
      aria-label="Notifications"
      className="fixed inset-x-3 top-16 z-[70] flex max-h-[calc(100vh-5rem)] w-auto max-w-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-[0_24px_70px_rgba(15,23,42,0.2)] animate-fade-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-[420px] sm:max-w-[calc(100vw-2rem)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
            <Bell className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">Notifications</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  {unreadCount} new
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {unreadCount ? 'Updates about your work and account' : 'You’re all caught up'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              title="Mark all as read"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Mark all read</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div role="tablist" aria-label="Notification filter" className="flex gap-1 border-b border-slate-100 bg-slate-50 px-4 py-2">
        {(['all', 'unread'] as const).map(filterOption => (
          <button
            key={filterOption}
            type="button"
            role="tab"
            aria-selected={filter === filterOption}
            onClick={() => setFilter(filterOption)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === filterOption
                ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                : 'text-slate-500 hover:bg-white hover:text-slate-800'
            }`}
          >
            {filterOption === 'all' ? `All (${userNotifications.length})` : `Unread (${unreadCount})`}
          </button>
        ))}
      </div>

      <div className="max-h-[420px] min-h-[150px] divide-y divide-slate-100 overflow-y-auto">
        {filteredList.length === 0 ? (
          <div className="flex min-h-[190px] flex-col items-center justify-center px-6 py-10 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-500">
              <Bell className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-sm font-bold text-slate-800">
              {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">New updates will appear here.</p>
          </div>
        ) : (
          filteredList.map(notif => (
            <article key={notif.id} className={`flex items-start gap-2 px-4 py-3.5 transition ${!notif.read ? 'bg-emerald-50/60' : 'bg-white hover:bg-slate-50'}`}>
              <button
                type="button"
                onClick={() => {
                  markNotificationRead(notif.id);
                  onActionClick?.(notif);
                  onClose();
                }}
                className="flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white">
                  {getIcon(notif.type)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={`truncate text-xs font-bold ${notif.read ? 'text-slate-700' : 'text-slate-950'}`}>{notif.title}</span>
                    {!notif.read && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" aria-label="Unread" />}
                  </span>
                  <span className="mt-1 block line-clamp-2 text-xs leading-relaxed text-slate-600">{notif.message}</span>
                  <span className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span>{notif.createdAt}</span>
                    {notif.amount != null && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                        +${notif.amount.toFixed(2)}
                      </span>
                    )}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={`Dismiss notification: ${notif.title}`}
                title="Dismiss notification"
                onClick={() => dismissNotification(notif.id)}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </article>
          ))
        )}
      </div>

      <div className="border-t border-slate-100 bg-white">
        <button
          type="button"
          onClick={() => setShowPreferences(value => !value)}
          aria-expanded={showPreferences}
          className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        >
          <span className="inline-flex items-center gap-2"><Settings className="h-3.5 w-3.5" />Notification preferences</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${showPreferences ? 'rotate-180' : ''}`} />
        </button>
        {showPreferences && (
          <div className="space-y-3 border-t border-slate-100 bg-slate-50/80 px-4 py-4">
            {([
              ['in_app_enabled', 'In-app notifications'],
              ['email_enabled', 'Email notifications']
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-3 text-xs font-medium text-slate-700">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={notificationPreferences[key]}
                  disabled={preferencesStatus === 'loading' || preferencesStatus === 'saving'}
                  onChange={event => void updatePreference(key, event.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>
            ))}

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">Browser notifications</p>
                <p className="mt-0.5 text-[10px] text-slate-500">On this browser while Trainluna is open</p>
              </div>
              {browserPermission === 'default' ? (
                <button type="button" onClick={() => void requestBrowserNotifications()} className="rounded-lg bg-emerald-700 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-emerald-800">
                  Enable
                </button>
              ) : browserPermission === 'granted' ? (
                <input
                  type="checkbox"
                  aria-label="Enable browser notifications on this browser"
                  checked={browserNotificationsEnabled}
                  onChange={event => toggleBrowserNotifications(event.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
              ) : (
                <span className="max-w-32 text-right text-[10px] font-semibold text-amber-700">
                  {browserPermission === 'denied' ? 'Blocked in browser settings' : 'Not supported'}
                </span>
              )}
            </div>
            {browserNotificationMessage && <p role="status" className="text-[10px] text-slate-600">{browserNotificationMessage}</p>}
            <p role="status" className={`text-[10px] ${preferencesStatus === 'error' ? 'text-rose-700' : 'text-slate-500'}`}>
              {preferencesError || (preferencesStatus === 'loading' ? 'Loading preferences…' : preferencesStatus === 'saving' ? 'Saving preferences…' : preferencesStatus === 'saved' ? 'Preferences saved.' : 'Choose where marketplace updates are sent.')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
