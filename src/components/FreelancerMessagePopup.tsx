import React, { ChangeEvent, FormEvent, KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, FileText, LoaderCircle, MessageCircle, Paperclip, Send, ShieldCheck, ShoppingBag, X } from 'lucide-react';
import MarketplaceContractsPanel from './MarketplaceContractsPanel';
import {
  fetchFreelancerServiceMessages,
  fetchMarketplaceCustomOffers,
  createMarketplaceCustomOffer,
  respondToMarketplaceCustomOffer,
  MarketplaceCustomOffer,
  fetchMyFreelancerServiceConversations,
  FreelancerServiceConversation,
  FreelancerServiceMessage,
  getFreelancerMessageAttachmentError,
  markFreelancerServiceConversationRead,
  signFreelancerServiceMessageAttachments,
  sendFreelancerServiceMessage,
  subscribeToFreelancerServiceMessages
} from '../lib/freelancerMarketplaceService';

type FreelancerMessagePopupProps = {
  conversationId: string;
  onClose: () => void;
  onOpenOrders: () => void;
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return fallback;
};

const formatMessageTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

const formatFileSize = (bytes: number) => bytes >= 1024 * 1024
  ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const Avatar: React.FC<{ name: string; url: string | null }> = ({ name, url }) => (
  url ? (
    <img src={url} alt="" className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover" />
  ) : (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-base font-bold text-emerald-900">
      {(name || 'U').slice(0, 1).toUpperCase()}
    </span>
  )
);

export const FreelancerMessagePopup: React.FC<FreelancerMessagePopupProps> = ({ conversationId, onClose, onOpenOrders }) => {
  const [conversation, setConversation] = useState<FreelancerServiceConversation | null>(null);
  const [messages, setMessages] = useState<FreelancerServiceMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [selectedAttachment, setSelectedAttachment] = useState<File | null>(null);
  const [isLoadingConversation, setIsLoadingConversation] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [connectionNotice, setConnectionNotice] = useState('');
  const [offers, setOffers] = useState<MarketplaceCustomOffer[]>([]);
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [showContracts, setShowContracts] = useState(false);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerScope, setOfferScope] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [offerDeliveryDays, setOfferDeliveryDays] = useState('7');
  const [offerRevisions, setOfferRevisions] = useState('1');
  const [isOfferSaving, setIsOfferSaving] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  const refreshConversation = useCallback(async () => {
    setIsLoadingConversation(true);
    try {
      const conversations = await fetchMyFreelancerServiceConversations();
      const current = conversations.find(item => item.id === conversationId);
      if (!current) throw new Error('This conversation is unavailable or you no longer have access to it.');
      setConversation(current);
      setOffers(await fetchMarketplaceCustomOffers(conversationId));
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Unable to load this conversation.'));
    } finally {
      setIsLoadingConversation(false);
    }
  }, [conversationId]);

  useEffect(() => {
    void refreshConversation();
  }, [refreshConversation]);

  useEffect(() => {
    if (!conversationId) return;
    let isCurrent = true;
    setIsLoadingMessages(true);
    setMessages([]);
    setError('');
    setConnectionNotice('');

    const refreshMessages = async () => {
      try {
        const result = await fetchFreelancerServiceMessages(conversationId);
        if (!isCurrent) return;
        setMessages(result);
        await markFreelancerServiceConversationRead(conversationId);
        if (isCurrent) void refreshConversation();
      } catch (loadError) {
        if (isCurrent) setError(getErrorMessage(loadError, 'Unable to load messages.'));
      } finally {
        if (isCurrent) setIsLoadingMessages(false);
      }
    };

    void refreshMessages();

    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToFreelancerServiceMessages(
        conversationId,
        message => {
          if (!isCurrent) return;
          void signFreelancerServiceMessageAttachments([message])
            .then(([signedMessage]) => {
              if (!isCurrent) return;
              setMessages(current => {
                if (current.some(item => item.id === signedMessage.id)) return current;
                return [...current, signedMessage].sort((left, right) =>
                  new Date(left.created_at).getTime() - new Date(right.created_at).getTime()
                );
              });
              void markFreelancerServiceConversationRead(conversationId)
                .then(() => refreshConversation())
                .catch(readError => setError(getErrorMessage(readError, 'Unable to update the read status.')));
            })
            .catch(attachmentError => setError(getErrorMessage(attachmentError, 'Unable to open the message attachment.')));
        },
        channelError => setConnectionNotice(channelError.message)
      );
    } catch (subscribeError) {
      setConnectionNotice(getErrorMessage(subscribeError, 'Live message updates are unavailable.'));
    }

    return () => {
      isCurrent = false;
      unsubscribe();
    };
  }, [conversationId, refreshConversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if ((!draft.trim() && !selectedAttachment) || isSending) return;
    setIsSending(true);
    setError('');
    try {
      const message = await sendFreelancerServiceMessage(conversationId, draft, selectedAttachment || undefined);
      setMessages(current => current.some(item => item.id === message.id)
        ? current
        : [...current, message].sort((left, right) =>
          new Date(left.created_at).getTime() - new Date(right.created_at).getTime()
        ));
      setDraft('');
      setSelectedAttachment(null);
      void refreshConversation();
    } catch (sendError) {
      setError(getErrorMessage(sendError, 'Unable to send your message.'));
    } finally {
      setIsSending(false);
    }
  };

  const handleCreateOffer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const price = Number(offerPrice);
    const deliveryDays = Number(offerDeliveryDays);
    const revisions = Number(offerRevisions);
    if (!offerTitle.trim() || offerScope.trim().length < 10 || !Number.isFinite(price) || price <= 0 || deliveryDays < 1) {
      setError('Enter a title, at least 10 characters of scope, a valid price, and delivery time.');
      return;
    }
    setIsOfferSaving(true);
    setError('');
    try {
      const offer = await createMarketplaceCustomOffer({ conversationId, title: offerTitle, scope: offerScope, priceAmount: price, currency: 'KES', deliveryDays, revisionsAllowed: revisions, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() });
      setOffers(current => [offer, ...current]);
      setShowOfferForm(false);
      setOfferTitle(''); setOfferScope(''); setOfferPrice('');
    } catch (offerError) {
      setError(getErrorMessage(offerError, 'Unable to create the custom offer.'));
    } finally {
      setIsOfferSaving(false);
    }
  };

  const handleOfferResponse = async (offer: MarketplaceCustomOffer, action: 'accept' | 'reject' | 'request_changes') => {
    setIsOfferSaving(true);
    setError('');
    try {
      const updated = await respondToMarketplaceCustomOffer(offer.id, action);
      setOffers(current => current.map(item => item.id === updated.id ? updated : item));
    } catch (responseError) {
      setError(getErrorMessage(responseError, 'Unable to update the custom offer.'));
    } finally {
      setIsOfferSaving(false);
    }
  };

  const handleAttachmentChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0] || null;
    event.currentTarget.value = '';
    if (!file) return;
    const attachmentError = getFreelancerMessageAttachmentError(file);
    if (attachmentError) {
      setSelectedAttachment(null);
      setError(attachmentError);
      return;
    }
    setError('');
    setSelectedAttachment(file);
  };

  const handleComposerKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <section
      role="dialog"
      aria-modal="false"
      aria-label={conversation ? `Message ${conversation.other_name}` : 'Service conversation'}
      className="connectfy-message-popup fixed bottom-0 left-0 z-[80] flex h-[min(88dvh,680px)] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:bottom-6 sm:left-6 sm:h-[min(600px,calc(100dvh-3rem))] sm:w-[min(400px,calc(100vw-3rem))] sm:rounded-2xl"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-emerald-700/20 bg-white px-5 py-4">
        {conversation ? (
          <Avatar name={conversation.other_name} url={conversation.other_avatar} />
        ) : (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700">
            <MessageCircle className="h-6 w-6" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold text-slate-900">
            {isLoadingConversation && !conversation ? 'Opening conversation…' : `Message ${conversation?.other_name || 'freelancer'}`}
          </h2>
          <p className="truncate text-xs text-slate-500">{conversation?.service_title || 'Trainluna service conversation'}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close conversation"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
        {conversation?.viewer_role === 'seller' && <button type="button" onClick={() => setShowOfferForm(current => !current)} className="mr-2 inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"><ShoppingBag className="h-3.5 w-3.5" /> Offer</button>}
        {conversation && <button type="button" onClick={() => setShowContracts(current => !current)} className="mr-2 inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"><FileText className="h-3.5 w-3.5" /> Contracts</button>}
      </header>

      {connectionNotice && (
        <p role="status" className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          {connectionNotice}
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto bg-white px-5 py-4">
        {showContracts && conversation && <MarketplaceContractsPanel
          conversationId={conversationId}
          viewerRole={conversation.viewer_role}
          onOpenOrders={onOpenOrders}
        />}
        {showOfferForm && conversation?.viewer_role === 'seller' && <form onSubmit={event => void handleCreateOffer(event)} className="mb-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-xs font-bold text-emerald-950">Create custom offer · KES</p>
          <input required minLength={5} maxLength={120} value={offerTitle} onChange={event => setOfferTitle(event.target.value)} placeholder="Offer title" className="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-xs" />
          <textarea required minLength={10} maxLength={3000} value={offerScope} onChange={event => setOfferScope(event.target.value)} rows={3} placeholder="Describe the scope and deliverables" className="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-xs" />
          <div className="grid grid-cols-3 gap-2"><input required type="number" min="1" step="0.01" value={offerPrice} onChange={event => setOfferPrice(event.target.value)} placeholder="Price" className="rounded-lg border border-emerald-200 bg-white px-2 py-2 text-xs" /><input required type="number" min="1" max="365" value={offerDeliveryDays} onChange={event => setOfferDeliveryDays(event.target.value)} placeholder="Days" className="rounded-lg border border-emerald-200 bg-white px-2 py-2 text-xs" /><input required type="number" min="0" max="10" value={offerRevisions} onChange={event => setOfferRevisions(event.target.value)} placeholder="Revisions" className="rounded-lg border border-emerald-200 bg-white px-2 py-2 text-xs" /></div>
          <button type="submit" disabled={isOfferSaving} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{isOfferSaving ? 'Sending…' : 'Send offer'}</button>
        </form>}
        {offers.length > 0 && <div className="mb-4 space-y-2">
          {offers.map(offer => <div key={offer.id} className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-slate-700"><div className="flex items-start justify-between gap-2"><div><p className="font-bold text-indigo-950">{offer.title}</p><p className="mt-1 whitespace-pre-wrap">{offer.scope}</p></div><span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase text-indigo-700">{offer.status.replaceAll('_', ' ')}</span></div><p className="mt-2 font-semibold text-slate-900">KES {Number(offer.price_amount).toLocaleString()} · {offer.delivery_days} days · {offer.revisions_allowed} revision{offer.revisions_allowed === 1 ? '' : 's'}</p>{offer.status === 'sent' && conversation?.viewer_role === 'buyer' && <div className="mt-2 flex gap-2"><button type="button" disabled={isOfferSaving} onClick={() => void handleOfferResponse(offer, 'accept')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" /> Accept & pay</button><button type="button" disabled={isOfferSaving} onClick={() => void handleOfferResponse(offer, 'request_changes')} className="rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 font-semibold text-indigo-800 disabled:opacity-50">Request changes</button><button type="button" disabled={isOfferSaving} onClick={() => void handleOfferResponse(offer, 'reject')} className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 font-semibold text-rose-700 disabled:opacity-50">Reject</button></div>}</div>)}
        </div>}
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-4 text-slate-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          Keep your conversations in Trainluna. Never share passwords or payment credentials.
        </div>

        {error && (
          <p role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </p>
        )}

        {isLoadingMessages && messages.length === 0 ? (
          <div className="flex justify-center py-10"><LoaderCircle className="h-5 w-5 animate-spin text-emerald-700" /></div>
        ) : messages.length === 0 ? (
          <div className="flex min-h-48 flex-col justify-end gap-3 pb-2">
            <p className="text-sm leading-6 text-slate-600">
              Ask {conversation?.other_name || 'the freelancer'} a question or share your project details, timeline, or budget.
            </p>
            {conversation && [
              `Hi ${conversation.other_name}, can you tell me more about this service?`,
              'Would it be possible to discuss a custom offer?',
              'What details do you need from me to get started?'
            ].map(suggestion => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setDraft(suggestion)}
                className="w-fit max-w-full truncate rounded-full border border-slate-200 bg-white px-4 py-2 text-left text-xs font-semibold text-slate-700 transition hover:border-emerald-500 hover:bg-emerald-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map(message => {
              const isOwnMessage = conversation?.viewer_role === 'buyer'
                ? message.sender_id === conversation.buyer_id
                : message.sender_id === conversation?.seller_id;
              return (
                <div key={message.id} className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                    isOwnMessage
                      ? 'connectfy-chat-message-own rounded-br-md bg-emerald-700 text-white'
                      : 'rounded-bl-md border border-slate-200 bg-slate-50 text-slate-800'
                  }`}>
                    {message.attachment_path && (
                      <div className={message.body ? 'mb-2' : ''}>
                        {message.attachment_url && message.attachment_mime_type?.startsWith('image/') ? (
                          <a href={message.attachment_url} target="_blank" rel="noopener noreferrer">
                            <img
                              src={message.attachment_url}
                              alt={message.attachment_name || 'Shared image'}
                              loading="lazy"
                              className="max-h-56 max-w-full rounded-lg object-contain"
                            />
                          </a>
                        ) : message.attachment_url && message.attachment_mime_type?.startsWith('video/') ? (
                          <video
                            src={message.attachment_url}
                            controls
                            playsInline
                            preload="metadata"
                            className="max-h-56 max-w-full rounded-lg"
                          />
                        ) : (
                          <p role="status" className={`text-xs ${isOwnMessage ? 'text-emerald-100' : 'text-slate-500'}`}>
                            {message.attachment_error || 'Loading attachment…'}
                          </p>
                        )}
                        {message.attachment_url && (
                          <a
                            href={message.attachment_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`mt-1 block max-w-full truncate text-xs underline underline-offset-2 ${isOwnMessage ? 'text-emerald-100' : 'text-slate-500'}`}
                          >
                            {message.attachment_name || 'Open attachment'}
                          </a>
                        )}
                      </div>
                    )}
                    {message.body && <p className="whitespace-pre-wrap break-words text-sm leading-5">{message.body}</p>}
                    <p className={`mt-1 text-right text-[10px] ${isOwnMessage ? 'text-emerald-100' : 'text-slate-400'}`}>
                      {formatMessageTime(message.created_at)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={event => void handleSend(event)} className="shrink-0 border-t border-slate-200 bg-white p-3">
        {selectedAttachment && (
          <div className="mb-2 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <Paperclip className="h-4 w-4 shrink-0 text-emerald-700" />
            <span className="min-w-0 flex-1 truncate">{selectedAttachment.name}</span>
            <span className="shrink-0 text-slate-500">{formatFileSize(selectedAttachment.size)}</span>
            <button
              type="button"
              onClick={() => setSelectedAttachment(null)}
              disabled={isSending}
              aria-label="Remove attachment"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-200 disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <input
          ref={attachmentInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
          onChange={handleAttachmentChange}
          className="sr-only"
          aria-label="Choose an image or video"
        />
        <div className="flex items-end gap-2 rounded-xl border border-slate-300 bg-white p-2 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-100">
          <button
            type="button"
            onClick={() => attachmentInputRef.current?.click()}
            disabled={isSending || !conversation}
            aria-label="Attach an image or video"
            title="Attach an image or video (images up to 10 MB, videos up to 50 MB)"
            className="grid h-10 w-9 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Paperclip className="h-5 w-5" />
          </button>
          <textarea
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            maxLength={5000}
            rows={2}
            aria-label="Write a message"
            placeholder="Write a message..."
            className="max-h-28 min-h-10 flex-1 resize-y border-0 bg-transparent px-2 py-1.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0"
          />
          <button
            type="submit"
            disabled={(!draft.trim() && !selectedAttachment) || isSending || !conversation}
            className="connectfy-message-primary inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {isSending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>{isSending ? 'Sending' : 'Send'}</span>
          </button>
        </div>
        <div className="mt-1 flex justify-between px-1 text-[10px] text-slate-400">
          <span>Enter to send · Shift + Enter for a new line</span>
          <span>{draft.length}/5000</span>
        </div>
      </form>
    </section>,
    document.body
  );
};
