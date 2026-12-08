import React, { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Headset, Mail, MessageSquare, Paperclip, RefreshCw, Send, UserRound, X } from 'lucide-react';
import {
  assignSupportConversation,
  getSupportAttachmentError,
  getSupportAdmins,
  getSupportInbox,
  getSupportMessages,
  sendSupportMessage,
  setSupportConversationStatus,
  subscribeToSupportConversation,
  subscribeToSupportInbox,
  SupportAdmin,
  SupportConversation,
  SupportConversationStatus,
  SupportMessage
} from '../lib/customerSupportService';
import { supabase } from '../lib/supabase';
import { SupportMessageAttachments } from './SupportMessageAttachments';

type StatusFilter = 'all' | SupportConversationStatus;
type ChannelFilter = 'all' | 'client' | 'freelancer';

const formatMessageDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const statusLabel: Record<SupportConversationStatus, string> = {
  open: 'Open',
  pending: 'Pending',
  resolved: 'Resolved'
};

const adminLabel = (admin?: SupportAdmin) => {
  if (!admin) return 'Unassigned';
  const level = admin.admin_access_level.replace('_', ' ');
  return `${admin.name} · ${level}`;
};

export const SupportInbox: React.FC = () => {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [admins, setAdmins] = useState<SupportAdmin[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState('');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [draft, setDraft] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [currentAdminId, setCurrentAdminId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isUpdatingConversation, setIsUpdatingConversation] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [realtimeMessage, setRealtimeMessage] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  const refreshInbox = useCallback(async () => {
    try {
      const [inbox, supportAdmins] = await Promise.all([getSupportInbox(), getSupportAdmins()]);
      setConversations(inbox);
      setAdmins(supportAdmins);
      setErrorMessage('');
    } catch (error) {
      console.error('Unable to load the customer support inbox:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Unable to load the support inbox.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshInbox();
    if (!supabase) return;

    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (error) throw error;
      if (active) setCurrentAdminId(data.user?.id || '');
    }).catch(error => {
      console.error('Unable to identify the current support administrator:', error);
      if (active) setErrorMessage(error instanceof Error ? error.message : 'Unable to identify the current administrator.');
    });

    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToSupportInbox(() => {
        void refreshInbox();
      }, error => {
        console.error('Customer support inbox realtime error:', error);
        setRealtimeMessage(error.message);
      });
    } catch (error) {
      console.error('Unable to subscribe to customer support inbox updates:', error);
      setRealtimeMessage(error instanceof Error ? error.message : 'Live inbox updates are unavailable.');
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshInbox]);

  const filteredConversations = useMemo(() => conversations.filter(conversation => (
    (statusFilter === 'all' || conversation.status === statusFilter)
    && (channelFilter === 'all' || conversation.customer_role === channelFilter)
  )), [channelFilter, conversations, statusFilter]);

  const selectedConversation = filteredConversations.find(item => item.id === selectedConversationId) || null;
  const selectedAssignee = admins.find(admin => admin.id === selectedConversation?.assigned_admin_id);
  const isAssignedToOtherAdmin = Boolean(
    selectedConversation?.assigned_admin_id
    && currentAdminId
    && selectedConversation.assigned_admin_id !== currentAdminId
  );
  const activeCount = conversations.filter(conversation => conversation.status !== 'resolved').length;
  const unassignedCount = conversations.filter(conversation => conversation.status !== 'resolved' && !conversation.assigned_admin_id).length;

  useEffect(() => {
    if (selectedConversation) return;
    setSelectedConversationId(filteredConversations[0]?.id || '');
  }, [filteredConversations, selectedConversation]);

  useEffect(() => {
    if (!selectedConversationId) {
      setMessages([]);
      return;
    }

    let active = true;
    setMessages([]);
    setSelectedFiles([]);
    setIsLoadingMessages(true);
    setErrorMessage('');

    const loadMessages = async () => {
      try {
        const supportMessages = await getSupportMessages(selectedConversationId);
        if (active) setMessages(supportMessages);
      } catch (error) {
        console.error('Unable to load support messages:', error);
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Unable to load this conversation.');
      } finally {
        if (active) setIsLoadingMessages(false);
      }
    };

    void loadMessages();

    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToSupportConversation(selectedConversationId, message => {
        if (!active) return;
        setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
        void refreshInbox();
      }, () => {
        void refreshInbox();
      }, error => {
        console.error('Support conversation realtime error:', error);
        setRealtimeMessage(error.message);
      });
    } catch (error) {
      console.error('Unable to subscribe to support conversation updates:', error);
      setRealtimeMessage(error instanceof Error ? error.message : 'Live conversation updates are unavailable.');
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshInbox, selectedConversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedConversation || (!draft.trim() && selectedFiles.length === 0) || isSending || selectedConversation.status === 'resolved') return;

    setIsSending(true);
    setErrorMessage('');
    try {
      const message = await sendSupportMessage(selectedConversation.id, 'admin', draft, selectedFiles);
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      setDraft('');
      setSelectedFiles([]);
      await refreshInbox();
    } catch (error) {
      console.error('Unable to send support reply:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Unable to send your reply.');
    } finally {
      setIsSending(false);
    }
  };

  const handleFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const newFiles = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (newFiles.length === 0) return;

    const combinedFiles = [...selectedFiles, ...newFiles];
    const attachmentError = getSupportAttachmentError(combinedFiles);
    if (attachmentError) {
      setErrorMessage(attachmentError);
      return;
    }
    setErrorMessage('');
    setSelectedFiles(combinedFiles);
  };

  const removeSelectedFile = (fileIndex: number) => {
    setSelectedFiles(current => current.filter((_, index) => index !== fileIndex));
  };

  const updateAssignment = async (adminId: string) => {
    if (!selectedConversation) return;
    setIsUpdatingConversation(true);
    setErrorMessage('');
    try {
      await assignSupportConversation(selectedConversation.id, adminId || null);
      await refreshInbox();
    } catch (error) {
      console.error('Unable to assign support conversation:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Unable to update the conversation assignment.');
    } finally {
      setIsUpdatingConversation(false);
    }
  };

  const updateStatus = async (status: SupportConversationStatus) => {
    if (!selectedConversation) return;
    setIsUpdatingConversation(true);
    setErrorMessage('');
    try {
      await setSupportConversationStatus(selectedConversation.id, status);
      await refreshInbox();
    } catch (error) {
      console.error('Unable to update support conversation status:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Unable to update the conversation status.');
    } finally {
      setIsUpdatingConversation(false);
    }
  };

  return (
    <section className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-emerald-800">
              <Headset className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Customer support inbox</h1>
              <p className="text-sm text-slate-500">Assign and respond to client and freelancer chats.</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800">{activeCount} active</span>
          <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">{unassignedCount} unassigned</span>
          <button
            type="button"
            onClick={() => void refreshInbox()}
            aria-label="Refresh support inbox"
            className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </header>

      {errorMessage && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{errorMessage}</p>}
      {realtimeMessage && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{realtimeMessage}</p>}

      <div className="grid min-h-[620px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="flex min-h-[300px] flex-col border-b border-slate-200 lg:border-b-0 lg:border-r">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <label className="block space-y-1 text-xs font-semibold text-slate-600">
              <span>Queue status</span>
              <select value={statusFilter} onChange={event => setStatusFilter(event.target.value as StatusFilter)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800">
                <option value="all">All conversations</option>
                <option value="open">Open · needs a reply</option>
                <option value="pending">Pending · awaiting customer</option>
                <option value="resolved">Resolved</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs font-semibold text-slate-600">
              <span>Support channel</span>
              <select value={channelFilter} onChange={event => setChannelFilter(event.target.value as ChannelFilter)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800">
                <option value="all">Clients and freelancers</option>
                <option value="client">Clients</option>
                <option value="freelancer">Freelancers</option>
              </select>
            </label>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {isLoading ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">Loading conversations…</p>
            ) : filteredConversations.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <MessageSquare className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-700">No conversations in this queue</p>
                <p className="mt-1 text-xs text-slate-500">New chats will appear here when customers contact support.</p>
              </div>
            ) : filteredConversations.map(conversation => {
              const assignedAdmin = admins.find(admin => admin.id === conversation.assigned_admin_id);
              const isSelected = conversation.id === selectedConversationId;
              return (
                <button
                  type="button"
                  key={conversation.id}
                  onClick={() => setSelectedConversationId(conversation.id)}
                  className={`w-full border-b border-slate-100 p-4 text-left transition ${isSelected ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-slate-900">{conversation.customer_name || 'Trainluna customer'}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-slate-500">{conversation.customer_email}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${
                      conversation.status === 'open' ? 'bg-emerald-100 text-emerald-800'
                        : conversation.status === 'pending' ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                    }`}>{statusLabel[conversation.status]}</span>
                  </span>
                  <span className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="capitalize">{conversation.customer_role}</span>
                    <span>{formatMessageDate(conversation.last_message_at)}</span>
                  </span>
                  <span className={`mt-2 block truncate text-xs ${conversation.last_message_role === 'customer' ? 'font-semibold text-slate-700' : 'text-slate-500'}`}>
                    {conversation.last_message_preview || 'New chat · waiting for the first message'}
                  </span>
                  <span className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">
                    <UserRound className="h-3 w-3" />
                    {adminLabel(assignedAdmin)}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="flex min-h-[420px] min-w-0 flex-col">
          {selectedConversation ? (
            <>
              <header className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-slate-900">{selectedConversation.customer_name || 'Trainluna customer'}</h2>
                  {selectedConversation.customer_email ? (
                    <a href={`mailto:${selectedConversation.customer_email}`} className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-emerald-700">
                      <Mail className="h-3 w-3" />{selectedConversation.customer_email}
                    </a>
                  ) : (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                      <Mail className="h-3 w-3" />No email on profile
                    </span>
                  )}
                  <p className="mt-1 text-[11px] capitalize text-slate-500">{selectedConversation.customer_role} support conversation</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="support-conversation-assignee">Assign conversation</label>
                  <select
                    id="support-conversation-assignee"
                    value={selectedConversation.assigned_admin_id || ''}
                    disabled={isUpdatingConversation}
                    onChange={event => void updateAssignment(event.target.value)}
                    className="max-w-[210px] rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700"
                  >
                    <option value="">Unassigned</option>
                    {admins.map(admin => <option key={admin.id} value={admin.id}>{adminLabel(admin)}</option>)}
                  </select>
                  <label className="sr-only" htmlFor="support-conversation-status">Conversation status</label>
                  <select
                    id="support-conversation-status"
                    value={selectedConversation.status}
                    disabled={isUpdatingConversation}
                    onChange={event => void updateStatus(event.target.value as SupportConversationStatus)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700"
                  >
                    <option value="open">Open</option>
                    <option value="pending">Pending</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              </header>

              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 px-4 py-5">
                {isLoadingMessages ? (
                  <p className="py-8 text-center text-sm text-slate-500">Loading conversation…</p>
                ) : messages.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">The customer has opened a chat. Send a reply to get started.</p>
                ) : messages.map(message => {
                  const isAdminMessage = message.sender_role === 'admin';
                  return (
                    <div key={message.id} className={`flex ${isAdminMessage ? 'justify-end' : 'justify-start'}`}>
                      <article className={`max-w-[85%] rounded-2xl px-3.5 py-3 ${
                        isAdminMessage ? 'rounded-br-md bg-emerald-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800'
                      }`}>
                        <div className={`mb-1 flex items-center justify-between gap-4 text-[10px] ${isAdminMessage ? 'text-emerald-100' : 'text-slate-500'}`}>
                          <span className="font-bold">{isAdminMessage ? (message.sender_id === currentAdminId ? 'You · Trainluna Support' : 'Trainluna Support') : selectedConversation.customer_name || 'Customer'}</span>
                          <time>{formatMessageDate(message.created_at)}</time>
                        </div>
                        {message.body && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>}
                        <SupportMessageAttachments attachments={message.attachments} />
                      </article>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {selectedConversation.status === 'resolved' ? (
                <p className="border-t border-slate-100 bg-slate-50 px-4 py-4 text-center text-sm text-slate-500">
                  This conversation is resolved. Reopen it to send another reply.
                </p>
              ) : isAssignedToOtherAdmin ? (
                <p className="border-t border-slate-100 bg-amber-50 px-4 py-4 text-center text-sm text-amber-900">
                  Assigned to {adminLabel(selectedAssignee)}. Change the assignee above to take over and reply.
                </p>
              ) : (
                <form onSubmit={event => void handleSend(event)} className="space-y-2 border-t border-slate-100 p-3">
                  {selectedFiles.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                      {selectedFiles.map((file, index) => (
                        <li key={`${file.name}-${file.lastModified}-${index}`} className="flex max-w-full items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700">
                          <span className="max-w-48 truncate">{file.name}</span>
                          <button
                            type="button"
                            onClick={() => removeSelectedFile(index)}
                            aria-label={`Remove ${file.name}`}
                            className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex items-end gap-2">
                    <input
                      ref={attachmentInputRef}
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                      onChange={handleFilesSelected}
                      className="hidden"
                      aria-label="Choose support attachments"
                    />
                    <button
                      type="button"
                      onClick={() => attachmentInputRef.current?.click()}
                      disabled={isSending}
                      aria-label="Attach files"
                      title="Attach files"
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                    <label className="sr-only" htmlFor="support-inbox-reply">Write a reply</label>
                    <textarea
                      id="support-inbox-reply"
                      value={draft}
                      onChange={event => setDraft(event.target.value)}
                      maxLength={5000}
                      rows={2}
                      placeholder="Write a reply or attach files…"
                      className="min-h-[44px] min-w-0 flex-1 resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                    />
                    <button
                      type="submit"
                      disabled={(!draft.trim() && selectedFiles.length === 0) || isSending}
                      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />{isSending ? 'Sending…' : 'Send'}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-500"><MessageSquare className="h-6 w-6" /></span>
              <h2 className="mt-4 text-base font-bold text-slate-800">Select a support conversation</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">Choose a chat from the inbox to read the conversation, assign an admin, and reply.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
