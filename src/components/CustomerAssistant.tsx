import React, { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { Headset, Minus, Paperclip, RotateCw, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getSupportAttachmentError,
  getMyActiveSupportConversation,
  getSupportMessages,
  sendSupportMessage,
  startSupportConversation,
  subscribeToSupportConversation,
  SupportConversation,
  SupportMessage
} from '../lib/customerSupportService';
import { supabase } from '../lib/supabase';
import { SupportMessageAttachments } from './SupportMessageAttachments';

type SupportRole = 'freelancer' | 'client';
type ChatMessage = {
  id: number;
  sender: 'assistant' | 'user';
  text: string;
  offerSupport?: boolean;
};

const supportEmail = 'support@connectfy.tech';
const greeting = 'Hi there! You’re chatting with Trainluna Help. I can point you to quick answers or help you contact our support team.';

const roleOptions: { role: SupportRole; label: string }[] = [
  { role: 'freelancer', label: 'I need help as a freelancer' },
  { role: 'client', label: 'I need help as a client' }
];

const quickTopics: Record<SupportRole, string[]> = {
  freelancer: ['Profile & portfolio', 'Services & orders', 'Earnings & payouts', 'Messages', 'Finding work'],
  client: ['Finding a freelancer', 'Service orders', 'Payments', 'Messages', 'Account access']
};

const getAnswer = (question: string, role: SupportRole): Omit<ChatMessage, 'id'> => {
  const text = question.toLowerCase();
  let answer = '';
  let offerSupport = false;

  if (/switch|change topic|start over/.test(text)) {
    answer = 'Sure. Choose whether you need help as a freelancer or a client.';
  } else if (/password|sign.?in|login|account|email|verify/.test(text)) {
    answer = 'Use Sign in to access your account. If you have forgotten your password, choose “Forgot password?” on the sign-in screen and follow the email instructions.';
  } else if (/payout|withdraw|earning|wallet|payment|billing|charge/.test(text)) {
    answer = role === 'freelancer'
      ? 'Open Wallet & Payouts in your account to review your balance, payout details, and transaction status. If a payout looks incorrect, contact support with the transaction details.'
      : 'Review the payment details shown in your order or checkout flow. For a charge or payment status you don’t recognize, contact support and include the related order details.';
    offerSupport = true;
  } else if (/find|hire|freelancer/.test(text)) {
    answer = role === 'client'
      ? 'Browse the Service Marketplace to find freelancers. Open a profile or service to review the details and use its contact or request action to get started.'
      : 'Browse Projects contains platform-managed project opportunities; Freelance Jobs contains roles posted by organizations. Use Service Marketplace to offer packaged services or manage service orders.';
  } else if (/order|service|request|deliver/.test(text)) {
    answer = role === 'freelancer'
      ? 'Check your marketplace workspace for service conversations and order updates. Keep project details and files in the Trainluna conversation so they stay with the order.'
      : 'Browse the Service Marketplace, open a service to review its details, then use its request or contact action to continue. You can follow updates from your marketplace workspace.';
  } else if (/message|contact|reply|conversation/.test(text)) {
    answer = 'Open Messages in your account to continue a conversation. If you are contacting a freelancer for the first time, use the contact action on their profile or service page.';
  } else if (/profile|portfolio|listing|service/.test(text)) {
    answer = role === 'freelancer'
      ? 'You can update your public profile and portfolio from Profile settings. Manage your service listings from the Service Marketplace area of your account.'
      : 'Open a freelancer’s profile to review their portfolio, services, and availability before contacting them.';
  } else if (/job|project|work|application|browse/.test(text)) {
    answer = role === 'freelancer'
      ? 'Use Browse Projects for platform-managed projects, Freelance Jobs for roles posted by organizations, and My Work to track platform projects plus client service orders.'
      : 'Use Freelance Jobs to post and manage roles, or visit the Service Marketplace to browse and hire freelancers.';
  } else if (/cancel|refund|dispute|problem|issue|help/.test(text)) {
    answer = 'For an order-specific problem, contact our support team with the order details and a short description of what happened. We can review the case and explain the available next steps.';
    offerSupport = true;
  } else {
    answer = 'I couldn’t find a reliable answer for that in the quick-help guide. Contact our support team and include a few details so they can help.';
    offerSupport = true;
  }

  return { sender: 'assistant', text: answer, offerSupport };
};

export const CustomerAssistant: React.FC = () => {
  const { role, accountRole } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<SupportRole | null>(null);
  const [draft, setDraft] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [authUserId, setAuthUserId] = useState('');
  const [liveConversation, setLiveConversation] = useState<SupportConversation | null>(null);
  const [liveMessages, setLiveMessages] = useState<SupportMessage[]>([]);
  const [isLiveChat, setIsLiveChat] = useState(false);
  const [isStartingLiveChat, setIsStartingLiveChat] = useState(false);
  const [isSendingLiveMessage, setIsSendingLiveMessage] = useState(false);
  const [liveChatError, setLiveChatError] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 0, sender: 'assistant', text: greeting }
  ]);
  const nextMessageId = useRef(1);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const liveConversationId = liveConversation?.id;

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [isOpen, isLiveChat, liveMessages, messages]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const client = supabase;
    void client.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (active) setAuthUserId(data.session?.user.id || '');
    }).catch(error => {
      console.error('Unable to verify customer support chat identity:', error);
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      setAuthUserId(session?.user.id || '');
      setLiveConversation(null);
      setLiveMessages([]);
      setIsLiveChat(false);
      setLiveChatError('');
      if (!session?.user) setSelectedRole(null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authUserId || role === 'admin' || accountRole === 'admin') return;
    if (role === 'client') setSelectedRole('client');
    else if (role === 'tester') setSelectedRole('freelancer');
  }, [accountRole, authUserId, role]);

  useEffect(() => {
    if (!isOpen || !isLiveChat || !liveConversationId) return;
    let active = true;
    setLiveChatError('');

    const loadMessages = async () => {
      try {
        const supportMessages = await getSupportMessages(liveConversationId);
        if (active) setLiveMessages(supportMessages);
      } catch (error) {
        console.error('Unable to load customer support messages:', error);
        if (active) setLiveChatError(error instanceof Error ? error.message : 'Unable to load support messages.');
      }
    };
    void loadMessages();

    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToSupportConversation(liveConversationId, message => {
        if (!active) return;
        setLiveMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      }, conversation => {
        if (active) setLiveConversation(conversation);
      }, error => {
        console.error('Customer support realtime error:', error);
        setLiveChatError(error.message);
      });
    } catch (error) {
      console.error('Unable to subscribe to customer support messages:', error);
      setLiveChatError(error instanceof Error ? error.message : 'Live support updates are unavailable.');
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isLiveChat, isOpen, liveConversationId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const appendMessage = (message: Omit<ChatMessage, 'id'>) => {
    setMessages(current => [...current, { ...message, id: nextMessageId.current++ }]);
  };

  const chooseRole = (role: SupportRole) => {
    setSelectedRole(role);
    appendMessage({
      sender: 'user',
      text: role === 'freelancer' ? 'I need help as a freelancer' : 'I need help as a client'
    });
    appendMessage({
      sender: 'assistant',
      text: 'Got it. Choose a topic below, or type your question.'
    });
  };

  const sendQuestion = (question: string) => {
    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) return;

    appendMessage({ sender: 'user', text: trimmedQuestion });
    setDraft('');

    if (/switch|change topic|start over/i.test(trimmedQuestion)) {
      setSelectedRole(null);
      appendMessage({ sender: 'assistant', text: 'Sure. Choose whether you need help as a freelancer or a client.' });
      return;
    }

    if (!selectedRole) {
      appendMessage({
        sender: 'assistant',
        text: 'First choose whether you need help as a freelancer or a client.',
      });
      return;
    }
    appendMessage(getAnswer(trimmedQuestion, selectedRole));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    sendQuestion(draft);
  };

  const restart = () => {
    setSelectedRole(null);
    setDraft('');
    setIsLiveChat(false);
    setLiveChatError('');
    setMessages([{ id: 0, sender: 'assistant', text: greeting }]);
    nextMessageId.current = 1;
  };

  const startLiveChat = async () => {
    if (!authUserId || !selectedRole || role === 'admin' || accountRole === 'admin') {
      setLiveChatError('Sign in as a client or freelancer to chat with the support team.');
      return;
    }

    setIsStartingLiveChat(true);
    setLiveChatError('');
    try {
      const activeConversation = await getMyActiveSupportConversation(selectedRole);
      const conversation = activeConversation || await startSupportConversation(selectedRole);
      setLiveConversation(conversation);
      setIsLiveChat(true);
      setLiveMessages(await getSupportMessages(conversation.id));
    } catch (error) {
      console.error('Unable to start customer support chat:', error);
      setLiveChatError(error instanceof Error ? error.message : 'Unable to start a support chat.');
    } finally {
      setIsStartingLiveChat(false);
    }
  };

  const requestSignIn = () => {
    window.dispatchEvent(new Event('trainluna-open-login'));
  };

  const sendLiveMessage = async (body: string, files: File[]) => {
    if (!liveConversation || liveConversation.status === 'resolved' || (!body.trim() && files.length === 0) || isSendingLiveMessage) return;
    setIsSendingLiveMessage(true);
    setLiveChatError('');
    try {
      const message = await sendSupportMessage(liveConversation.id, 'customer', body, files);
      setLiveMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      setDraft('');
      setSelectedFiles([]);
    } catch (error) {
      console.error('Unable to send customer support message:', error);
      setLiveChatError(error instanceof Error ? error.message : 'Unable to send your support message.');
    } finally {
      setIsSendingLiveMessage(false);
    }
  };

  const handleFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const newFiles = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (newFiles.length === 0) return;

    const combinedFiles = [...selectedFiles, ...newFiles];
    const attachmentError = getSupportAttachmentError(combinedFiles);
    if (attachmentError) {
      setLiveChatError(attachmentError);
      return;
    }
    setLiveChatError('');
    setSelectedFiles(combinedFiles);
  };

  const removeSelectedFile = (fileIndex: number) => {
    setSelectedFiles(current => current.filter((_, index) => index !== fileIndex));
  };

  return (
    <>
      {isOpen && (
        <section
          role="dialog"
          aria-label="Trainluna customer assistant"
          className="fixed bottom-24 right-4 z-[80] flex h-[min(560px,calc(100dvh-7.5rem))] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_70px_rgba(15,23,42,0.22)] animate-fade-in sm:bottom-24 sm:right-6"
        >
          <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-emerald-500 bg-slate-950 text-white ring-2 ring-emerald-100">
                <Headset className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-slate-900">Trainluna Customer Support</h2>
                <p className="text-[11px] text-slate-500">Quick answers · support team chat</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={restart}
                aria-label="Start a new support conversation"
                title="Start over"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Minimize customer support"
                title="Minimize"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <Minus className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-white px-4 py-4">
            {isLiveChat && liveConversation ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsLiveChat(false)}
                  className="text-xs font-semibold text-emerald-700 underline underline-offset-2"
                >
                  Back to quick help
                </button>
                {liveMessages.length === 0 && (
                  <p className="rounded-xl bg-slate-100 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
                    You’re connected to the support inbox. Send a message and an admin will reply here.
                  </p>
                )}
                {liveMessages.map(message => {
                  const isCustomerMessage = message.sender_role === 'customer';
                  return (
                    <div key={message.id} className={`flex ${isCustomerMessage ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[88%] rounded-2xl px-3.5 py-3 text-[13px] leading-relaxed ${
                        isCustomerMessage
                          ? 'rounded-br-md bg-emerald-700 text-white'
                          : 'rounded-bl-md bg-slate-100 text-slate-800'
                      }`}>
                        <p className={`mb-1 text-[10px] font-bold ${isCustomerMessage ? 'text-emerald-100' : 'text-slate-500'}`}>
                          {isCustomerMessage ? 'You' : 'Trainluna Support'}
                        </p>
                        {message.body && <p className="whitespace-pre-wrap">{message.body}</p>}
                        <SupportMessageAttachments attachments={message.attachments} />
                      </div>
                    </div>
                  );
                })}
                {liveConversation.status === 'resolved' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                    <p className="text-xs text-slate-600">This support conversation is resolved.</p>
                    <button type="button" onClick={() => void startLiveChat()} className="mt-2 text-xs font-bold text-emerald-700 underline underline-offset-2">
                      Start another chat
                    </button>
                  </div>
                )}
                {liveChatError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{liveChatError}</p>}
              </>
            ) : (
              <>
                {messages.map(message => (
                  <div key={message.id} className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[88%] rounded-2xl px-3.5 py-3 text-[13px] leading-relaxed ${
                      message.sender === 'user'
                        ? 'rounded-br-md bg-emerald-700 text-white'
                        : 'rounded-bl-md bg-slate-100 text-slate-800'
                    }`}>
                      <p className="whitespace-pre-wrap">{message.text}</p>
                      {message.offerSupport && (
                        <a
                          href={`mailto:${supportEmail}?subject=Trainluna%20support`}
                          className="mt-2 inline-flex font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                        >
                          Email Trainluna support
                        </a>
                      )}
                    </div>
                  </div>
                ))}

                {!selectedRole ? (
                  <div className="flex flex-col items-center gap-2 pt-1">
                    {roleOptions.map(option => (
                      <button
                        key={option.role}
                        type="button"
                        onClick={() => chooseRole(option.role)}
                        className="max-w-full rounded-full border border-slate-300 bg-white px-4 py-2 text-center text-xs font-semibold text-slate-700 transition hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      {quickTopics[selectedRole].map(topic => (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => sendQuestion(topic)}
                          className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-900"
                        >
                          {topic}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => sendQuestion('switch')}
                        className="rounded-full border border-transparent px-3 py-1.5 text-[11px] font-semibold text-slate-500 underline underline-offset-2 hover:text-slate-800"
                      >
                        Switch topic
                      </button>
                    </div>
                    {role === 'admin' || accountRole === 'admin' ? (
                      <p className="text-center text-xs text-slate-500">Admins can respond to customer chats from the Support Inbox.</p>
                    ) : authUserId ? (
                      <button
                        type="button"
                        onClick={() => void startLiveChat()}
                        disabled={isStartingLiveChat}
                        className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {isStartingLiveChat ? 'Connecting…' : 'Chat with a support admin'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={requestSignIn}
                        className="w-full rounded-xl border border-emerald-700 px-4 py-2.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-50"
                      >
                        Sign in to chat with support
                      </button>
                    )}
                    {liveChatError && <p role="alert" className="w-full rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{liveChatError}</p>}
                  </>
                )}
              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={event => {
              event.preventDefault();
              if (isLiveChat) void sendLiveMessage(draft, selectedFiles);
              else handleSubmit(event);
            }}
            className="space-y-2 border-t border-slate-100 bg-white p-3"
          >
            {isLiveChat && selectedFiles.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {selectedFiles.map((file, index) => (
                  <li key={`${file.name}-${file.lastModified}-${index}`} className="flex max-w-full items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] text-slate-700">
                    <span className="max-w-40 truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => removeSelectedFile(index)}
                      aria-label={`Remove ${file.name}`}
                      className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-2">
              {isLiveChat && (
                <>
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
                    disabled={isSendingLiveMessage || liveConversation?.status === 'resolved'}
                    aria-label="Attach files"
                    title="Attach files"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                </>
              )}
              <label htmlFor="customer-assistant-message" className="sr-only">Type your support question</label>
              <input
                id="customer-assistant-message"
                value={draft}
                onChange={event => setDraft(event.target.value)}
                maxLength={isLiveChat ? 5000 : 500}
                placeholder={isLiveChat ? 'Message the support team…' : 'Type your question...'}
                disabled={isLiveChat && liveConversation?.status === 'resolved'}
                className="min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
              />
              <button
                type="submit"
                disabled={
                  (!draft.trim() && (!isLiveChat || selectedFiles.length === 0))
                  || (isLiveChat && (isSendingLiveMessage || liveConversation?.status === 'resolved'))
                }
                aria-label="Send question"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-700 text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
          <p className="border-t border-slate-50 px-4 py-1.5 text-center text-[10px] text-slate-400">
            For personal help, email <a className="font-medium text-slate-600 underline" href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </p>
        </section>
      )}

      <button
        type="button"
        aria-label={isOpen ? 'Customer assistant open' : 'Open customer assistant'}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(value => !value)}
        className="fixed bottom-5 right-5 z-[80] grid h-14 w-14 place-items-center rounded-full border-2 border-emerald-500 bg-slate-950 text-white shadow-[0_8px_24px_rgba(15,23,42,0.28)] ring-4 ring-emerald-100 transition hover:scale-105 hover:bg-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
      >
        {isOpen ? <X className="h-6 w-6" /> : <Headset className="h-6 w-6" />}
      </button>
    </>
  );
};
