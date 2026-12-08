import React, { useCallback, useEffect, useState } from 'react';
import { Inbox, LoaderCircle, MessageCircle, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fetchMyFreelancerServiceConversations,
  FreelancerServiceConversation
} from '../lib/freelancerMarketplaceService';
import { FreelancerMessagePopup } from './FreelancerMessagePopup';

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return fallback;
};

const formatConversationDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const Avatar: React.FC<{ name: string; url: string | null }> = ({ name, url }) => (
  url ? (
    <img src={url} alt="" className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover" />
  ) : (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-base font-bold text-emerald-900">
      {(name || 'U').slice(0, 1).toUpperCase()}
    </span>
  )
);

export const MessagesPage: React.FC = () => {
  const { setActiveTab } = useApp();
  const [conversations, setConversations] = useState<FreelancerServiceConversation[]>([]);
  const [popupConversationId, setPopupConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const result = await fetchMyFreelancerServiceConversations();
      setConversations(result);
      setError('');
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Unable to load your conversations.'));
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
    const intervalId = window.setInterval(() => void loadConversations(true), 15000);
    return () => window.clearInterval(intervalId);
  }, [loadConversations]);

  useEffect(() => {
    const requestedConversationId = new URLSearchParams(window.location.search).get('conversationId');
    if (requestedConversationId) setPopupConversationId(requestedConversationId);
  }, []);

  const closePopup = () => {
    setPopupConversationId(null);
    const params = new URLSearchParams(window.location.search);
    params.delete('conversationId');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    void loadConversations(true);
  };

  const openMarketplaceOrders = () => {
    closePopup();
    const params = new URLSearchParams(window.location.search);
    params.set('marketplaceView', 'orders');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveTab('marketplace');
  };

  return (
    <div className="connectfy-messaging mx-auto w-full max-w-5xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">Trainluna inbox</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Messages</h1>
          <p className="mt-1 text-sm text-slate-600">Open a conversation in a floating chat window.</p>
        </div>
        <button
          type="button"
          onClick={() => void loadConversations()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => void loadConversations()} className="font-bold underline underline-offset-2">Try again</button>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-bold text-slate-900">Your conversations</h2>
          <p className="mt-1 text-xs text-slate-500">{conversations.length} conversation{conversations.length === 1 ? '' : 's'}</p>
        </div>
        {isLoading && conversations.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-4 py-14 text-sm text-slate-500">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Loading conversations
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500"><Inbox className="h-6 w-6" /></span>
            <h3 className="mt-4 text-sm font-bold text-slate-900">No conversations yet</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">Open a service listing and message the freelancer to start a conversation.</p>
            <button type="button" onClick={() => setActiveTab('marketplace')} className="connectfy-message-primary mt-4 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800">
              Browse services
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {conversations.map(conversation => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setPopupConversationId(conversation.id)}
                className="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-slate-50 sm:px-5"
              >
                <Avatar name={conversation.other_name} url={conversation.other_avatar} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold text-slate-900">{conversation.other_name}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{formatConversationDate(conversation.last_message_at)}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-500">{conversation.service_title}</span>
                  <span className="mt-1 block truncate text-xs text-slate-600">{conversation.last_message_body || 'Conversation started'}</span>
                </span>
                {conversation.unread_count > 0 && (
                  <span className="connectfy-message-unread grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-emerald-700 px-1 text-[10px] font-bold text-white">
                    {conversation.unread_count > 9 ? '9+' : conversation.unread_count}
                  </span>
                )}
                <MessageCircle className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        )}
      </section>

      {popupConversationId && (
        <FreelancerMessagePopup conversationId={popupConversationId} onClose={closePopup} onOpenOrders={openMarketplaceOrders} />
      )}
    </div>
  );
};
