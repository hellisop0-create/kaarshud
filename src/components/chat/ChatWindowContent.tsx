import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, Image as ImageIcon, CheckCheck, ArrowLeft, Loader2, Handshake, Check, X, ArrowDown, Briefcase } from 'lucide-react';
import { ChatMessage, Conversation, FirestoreTimestampLike } from '../../types/marketplace';
import {
  markConversationRead,
  respondToDealOffer,
  sendChatMessage,
  subscribeConversationMessages,
  updateConversationPresence,
} from '../../services/chat/chatService';
import { uploadFileToStorage } from '../../services/firebase/storage';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { formatCurrency, formatRelativeTime } from '../../utils/formatters';
import { ResilientImage } from '../common/ResilientImage';
import { CustomSelect } from '../common/CustomSelect';
import { listCompletionReportsForCustomer, reportWorkCompleted, updateWorkCompletionRating } from '../../services/completionService';
import { getJobRequest, getJobStatus } from '../../services/jobs/jobService';

interface ChatWindowContentProps {
  conversation: Conversation;
  onBack?: () => void;
  compact?: boolean;
}

export function ChatWindowContent({
  conversation,
  onBack,
  compact = false,
}: ChatWindowContentProps) {
  const { firebaseUser, userProfile } = useAuth();
  const navigate = useNavigate();
  const { t } = useLocale();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [showHireForm, setShowHireForm] = useState(false);
  const [showHireHint, setShowHireHint] = useState(true);
  const [showCompletionPrompt, setShowCompletionPrompt] = useState(false);
  const [showRatingPrompt, setShowRatingPrompt] = useState(false);
  const [completionHireToRate, setCompletionHireToRate] = useState<ChatMessage | null>(null);
  const [selectedRating, setSelectedRating] = useState(0);
  const [completionReportId, setCompletionReportId] = useState('');
  const [completionSubmitting, setCompletionSubmitting] = useState(false);
  const [completionReportsLoaded, setCompletionReportsLoaded] = useState(false);
  const [jobIsActive, setJobIsActive] = useState(() => conversation.status !== 'closed');
  const [jobStatusResolved, setJobStatusResolved] = useState(() => !conversation.jobId || conversation.status === 'closed');
  const [resolvedJobTitle, setResolvedJobTitle] = useState(conversation.jobTitle || '');
  const [customerCompletionReports, setCustomerCompletionReports] = useState<Array<{ id: string; requestId: string; conversationId: string; rating?: number; scheduledTime: string }>>([]);
  const [offerAmount, setOfferAmount] = useState('');
  const [counterOfferAmount, setCounterOfferAmount] = useState('');
  const [showCounterOffer, setShowCounterOffer] = useState(false);
  const [hireDetails, setHireDetails] = useState('');
  const [hireDay] = useState(() => {
    const today = new Date();
    return [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
  });
  const [hireTime, setHireTime] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const uid = firebaseUser?.uid || '';
  const isCustomer = conversation.customerId === uid;
  const peerName = isCustomer ? conversation.professionalName : conversation.customerName;
  const peerPhoto = isCustomer ? conversation.professionalPhoto : conversation.customerPhoto;
  const peerId = isCustomer ? conversation.professionalId : conversation.customerId;
  const peerLastSeen = conversation.presence?.[peerId];
  const peerLastSeenMs = peerLastSeen && typeof peerLastSeen === 'object' && 'toMillis' in peerLastSeen
    ? (peerLastSeen as FirestoreTimestampLike & { toMillis?: () => number; seconds: number }).toMillis?.() || (peerLastSeen as { seconds: number }).seconds * 1000
    : peerLastSeen instanceof Date ? peerLastSeen.getTime() : 0;
  const peerOnline = peerLastSeenMs > Date.now() - 30_000;
  const chatIsClosed = Boolean(conversation.status === 'closed' || (conversation.jobId && !jobIsActive));
  const canMakeDeal = isCustomer && jobStatusResolved && !chatIsClosed;
  const currentHireDayLabel = new Date(`${hireDay}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric' });
  const todayKey = (() => { const today = new Date(); return [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-'); })();
  const acceptedHireMessage = [...messages].reverse().find((message) => message.type === 'hire_request' && message.offerStatus === 'accepted' && message.hireDateTime?.slice(0, 10) === todayKey);
  const completionPromptKey = acceptedHireMessage ? `bluecollor_completion_prompt_${conversation.id}_${acceptedHireMessage.id}` : '';
  const completionSnoozeKey = acceptedHireMessage ? `bluecollor_completion_snooze_${conversation.id}_${acceptedHireMessage.id}` : '';

  useEffect(() => {
    setResolvedJobTitle(conversation.jobTitle || '');
    if (!conversation.jobId || conversation.jobTitle) return;
    void getJobRequest(conversation.jobId).then((job) => setResolvedJobTitle(job?.title || ''));
  }, [conversation.jobId, conversation.jobTitle]);

  useEffect(() => {
    let cancelled = false;
    setJobIsActive(conversation.status !== 'closed');
    setJobStatusResolved(!conversation.jobId || conversation.status === 'closed');
    if (conversation.status === 'closed') return () => { cancelled = true; };
    void getJobStatus(conversation.jobId).then((status) => {
      if (!cancelled && conversation.jobId) {
        setJobIsActive(Boolean(status && ['open', 'quoted', 'booked'].includes(status)));
        setJobStatusResolved(true);
      }
    });
    return () => { cancelled = true; };
  }, [conversation.jobId]);

  useEffect(() => {
    setShowCompletionPrompt(false);
    if (!completionReportsLoaded) return;
    if (customerCompletionReports.some(
      (report) => report.conversationId === conversation.id && report.requestId === acceptedHireMessage?.id
    )) return;
    if (completionPromptKey && sessionStorage.getItem(completionPromptKey) === 'shown') {
      return;
    }
    if (!completionSnoozeKey) return;
    const snoozeUntil = Number(sessionStorage.getItem(completionSnoozeKey) || 0);
    const remaining = snoozeUntil - Date.now();
    if (remaining > 0) {
      setShowCompletionPrompt(false);
      const timer = window.setTimeout(() => {
        sessionStorage.removeItem(completionSnoozeKey);
        setShowCompletionPrompt(true);
      }, remaining);
      return () => window.clearTimeout(timer);
    }
    sessionStorage.removeItem(completionSnoozeKey);
    if (acceptedHireMessage) setShowCompletionPrompt(true);
  }, [completionPromptKey, completionSnoozeKey, acceptedHireMessage, completionReportsLoaded, customerCompletionReports, conversation.id]);

  useEffect(() => {
    if (!isCustomer || !uid) return;
    setCompletionReportsLoaded(false);
    void listCompletionReportsForCustomer(uid)
      .then(setCustomerCompletionReports)
      .catch(() => setCustomerCompletionReports([]))
      .finally(() => setCompletionReportsLoaded(true));
  }, [isCustomer, uid]);

  useEffect(() => {
    if (!isCustomer || !completionReportsLoaded || !acceptedHireMessage) return;
    const alreadyReported = customerCompletionReports.some(
      (report) => report.conversationId === conversation.id && report.requestId === acceptedHireMessage.id
    );
    if (alreadyReported) setShowCompletionPrompt(false);
  }, [isCustomer, completionReportsLoaded, customerCompletionReports, conversation.id, acceptedHireMessage]);

  useEffect(() => {
    const pendingReport = customerCompletionReports.find((report) => report.conversationId === conversation.id && !report.rating && report.scheduledTime.slice(0, 10) === todayKey);
    if (pendingReport && acceptedHireMessage) {
      setCompletionReportId(pendingReport.id);
      setCompletionHireToRate(acceptedHireMessage);
      setShowRatingPrompt(true);
    }
  }, [customerCompletionReports, conversation.id, acceptedHireMessage, todayKey]);
  const hireTimeOptions = Array.from({ length: 29 }, (_, index) => {
    const totalMinutes = 8 * 60 + index * 30;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const value = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    return { value, label: value };
  });

  useEffect(() => {
    if (!uid) return;
    void updateConversationPresence(conversation.id, uid);
    const presenceTimer = window.setInterval(() => void updateConversationPresence(conversation.id, uid), 15_000);
    const unsub = subscribeConversationMessages(conversation.id, (msgs) => {
      // Update the local receipt immediately; Firestore then persists it in the background.
      setMessages(msgs.map((message) => message.senderId !== uid
        ? { ...message, seenBy: Array.from(new Set([...(message.seenBy || []), uid])) }
        : message));
      void markConversationRead(conversation.id, uid, msgs.filter((message) => message.senderId !== uid).map((message) => message.id));
    });
    return () => {
      window.clearInterval(presenceTimer);
      unsub();
    };
  }, [conversation.id, uid]);

  useEffect(() => {
    const scrollToLatest = () => bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    const frame = window.requestAnimationFrame(scrollToLatest);
    const timer = window.setTimeout(scrollToLatest, 80);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [conversation.id, messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !text.trim() || sending) return;
    setSending(true);
    setError('');
    const messageText = text.trim();
    // Clear the composer immediately so the already-submitted text does not
    // remain visible while Firestore finishes the write.
    setText('');
    try {
      await sendChatMessage({
        conversation,
        senderId: uid,
        senderName: userProfile?.fullName || firebaseUser?.displayName || 'Member',
        text: messageText,
      });
      window.requestAnimationFrame(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
    } catch (err) {
      setText(messageText);
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uid) return;
    setUploadingImage(true);
    setError('');
    try {
      const url = await uploadFileToStorage(`chat/${conversation.id}/${uid}`, file);
      await sendChatMessage({
        conversation,
        senderId: uid,
        senderName: userProfile?.fullName || firebaseUser?.displayName || 'Member',
        imageUrl: url,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleOfferResponse = async (message: ChatMessage, decision: 'accepted' | 'rejected') => {
    if (!uid) return;
    setError('');
    try {
      await respondToDealOffer({ conversation, messageId: message.id, userId: uid, decision });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to respond to offer.');
    }
  };

  const handleCounterOffer = async (message: ChatMessage) => {
    const amount = Number(counterOfferAmount);
    if (!uid || !Number.isFinite(amount) || amount <= 0 || sending) return;
    setSending(true);
    setError('');
    try {
      await sendChatMessage({
        conversation,
        senderId: uid,
        senderName: userProfile?.fullName || firebaseUser?.displayName || 'Member',
        offerAmount: amount,
        hireDetails: message.hireDetails || 'Counter offer',
        hireDateTime: message.hireDateTime || `${hireDay}T${hireTime || '09:00'}`,
      });
      setCounterOfferAmount('');
      setShowCounterOffer(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send counter offer.');
    } finally { setSending(false); }
  };

  const handleHireSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(offerAmount);
    if (!uid || !hireDetails.trim() || !hireDay || !hireTime || !Number.isFinite(amount) || amount <= 0 || sending) return;
    setSending(true);
    setError('');
    try {
      await sendChatMessage({ conversation, senderId: uid, senderName: userProfile?.fullName || firebaseUser?.displayName || 'Member', offerAmount: amount, hireDetails: hireDetails.trim(), hireDateTime: `${hireDay}T${hireTime}` });
      setOfferAmount(''); setHireDetails(''); setHireTime(''); setShowHireForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send hire request.');
    } finally { setSending(false); }
  };

  return (
    <div className="relative flex flex-col h-full bg-[var(--bc-bg-main)]">
      {/* Conversation Bar */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--bc-border)] bg-[var(--bc-bg-secondary)] shrink-0 safe-top">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="min-w-[44px] min-h-[44px] -ml-2 rounded-xl text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] hover:bg-[var(--bc-bg-elevated)] cursor-pointer flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div
          onClick={() => {
            if (isCustomer) navigate(`/professionals/${conversation.professionalId}`, { state: { from: '/chats' } });
          }}
          role={isCustomer ? 'button' : undefined}
          tabIndex={isCustomer ? 0 : undefined}
          onKeyDown={(event) => {
            if (isCustomer && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
              navigate(`/professionals/${conversation.professionalId}`, { state: { from: '/chats' } });
            }
          }}
          aria-label={isCustomer ? `View ${peerName}'s profile` : peerName}
          className={`flex min-w-0 flex-1 items-center gap-3 text-left ${isCustomer ? 'cursor-pointer' : 'cursor-default'}`}
        >
          <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-[var(--bc-border)]">
            <ResilientImage src={peerPhoto} alt={peerName} fallbackLabel={peerName.slice(0, 2)} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[var(--bc-text-primary)] truncate">{peerName}</p>
            <p className="text-[11px] text-[var(--bc-text-secondary)] truncate">
              {isCustomer ? t('Service Professional') : t('Customer')}
            </p>
            {resolvedJobTitle && (
              <button type="button" onClick={(event) => { event.stopPropagation(); if (conversation.jobId) navigate(`/jobs/${conversation.jobId}`, { state: { returnConversationId: conversation.id } }); }} className="mt-1 inline-flex max-w-full items-center gap-1 text-[11px] font-semibold text-[#4DA3FF] truncate">
                <Briefcase className="h-3 w-3 shrink-0" /> {peerName} &gt; {resolvedJobTitle}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mx-3 mt-3 flex shrink-0 items-start gap-2.5 rounded-xl border border-[#D99B26]/35 bg-[#D99B26]/10 px-3 py-2.5 text-xs leading-relaxed text-[var(--bc-text-primary)]" role="note">
        <span className="mt-0.5 text-[#D99B26]" aria-hidden="true">⚠</span>
        <p><span className="font-semibold">Safety reminder:</span> Do not share any personal information in chat.</p>
      </div>

      {/* Messages */}
      <div
        className={`flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[var(--bc-bg-main)] ${
          compact ? 'max-h-[300px]' : ''
        }`}
      >
        {messages.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--bc-text-secondary)]">
            {t('No messages yet. Start the conversation below.')}
          </div>
        ) : (
          messages.map((msg) => {
            const mine = msg.senderId === uid;
            const isOffer = msg.type === 'offer' || msg.type === 'hire_request';
            const isHireRequest = msg.type === 'hire_request';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    isOffer
                      ? 'bg-[var(--bc-bg-card)] text-[var(--bc-text-primary)] border border-[#4DA3FF]/40 min-w-[220px]'
                      :
                    mine
                      ? 'bg-[#2684FF] text-white'
                      : 'bg-[var(--bc-bg-card)] text-[var(--bc-text-primary)] border border-[var(--bc-border)]'
                  }`}
                >
                  {isOffer && (
                    <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4DA3FF]">
                      {isHireRequest
                        ? (mine ? (isCustomer ? 'Your deal offer' : 'Your worker deal offer') : (isCustomer ? 'Worker deal offer' : 'Client deal offer'))
                        : t('Deal price offer')}
                    </p>
                      <p className="text-2xl font-bold">{formatCurrency(msg.offerAmount || 0)}</p>
                      {isHireRequest && <><p className="text-xs text-[var(--bc-text-primary)] whitespace-pre-wrap">{msg.hireDetails}</p><p className="text-xs text-[var(--bc-text-secondary)]">Requested time: {msg.hireDateTime}</p><p className="text-[11px] text-[var(--bc-text-secondary)]">Payment: Coming soon</p></>}
                      <p className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                        msg.offerStatus === 'accepted'
                          ? 'bg-[#00B96B]/15 text-[#00B96B]'
                          : msg.offerStatus === 'rejected'
                          ? 'bg-[#EF5350]/15 text-[#EF5350]'
                          : 'bg-[var(--bc-bg-elevated)] text-[var(--bc-text-secondary)]'
                      }`}>
                        {msg.offerStatus === 'accepted' ? t('Offer accepted') : msg.offerStatus === 'rejected' ? t('Offer declined') : t('Waiting for response')}
                      </p>
                      {!mine && msg.offerStatus === 'pending' && (
                        <div className="space-y-2 pt-1">
                        <div className="flex gap-2">
                          <button type="button" onClick={() => void handleOfferResponse(msg, 'accepted')} className="inline-flex items-center gap-1 rounded-lg bg-[#00B96B]/15 px-3 py-2 text-xs font-semibold text-[#00B96B]">
                            <Check className="h-3.5 w-3.5" /> {t('Accept')}
                          </button>
                          <button type="button" onClick={() => void handleOfferResponse(msg, 'rejected')} className="inline-flex items-center gap-1 rounded-lg bg-[#EF5350]/10 px-3 py-2 text-xs font-semibold text-[#EF5350]">
                            <X className="h-3.5 w-3.5" /> Decline
                          </button>
                        </div>
                        <label className="flex items-center gap-2 text-xs text-[var(--bc-text-secondary)]">
                          <input type="checkbox" checked={showCounterOffer} onChange={(event) => setShowCounterOffer(event.target.checked)} />
                          Not satisfied with your offer
                        </label>
                        {showCounterOffer && (
                          <div className="flex gap-2">
                            <input type="number" min="0.01" step="0.01" inputMode="decimal" value={counterOfferAmount} onChange={(event) => setCounterOfferAmount(event.target.value)} placeholder="Your amount" className="bc-input min-w-0 flex-1 rounded-lg px-2 py-2 text-xs" />
                            <button type="button" disabled={!counterOfferAmount || sending} onClick={() => void handleCounterOffer(msg)} className="bc-btn-primary rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50">Offer</button>
                          </div>
                        )}
                        </div>
                      )}
                    </div>
                  )}
                  {msg.imageUrl && (
                    <div className="mb-2 rounded-xl overflow-hidden max-w-[240px]">
                      <ResilientImage
                        src={msg.imageUrl}
                        alt="Attachment"
                        className="w-full h-auto object-cover"
                      />
                    </div>
                  )}
                  {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                </div>
                <div className="flex items-center gap-1 mt-1 text-[11px] text-[var(--bc-text-secondary)]">
                  <span>{formatRelativeTime(msg.createdAt)}</span>
                  {mine && (
                    peerId !== uid && msg.seenBy?.includes(peerId)
                      ? <CheckCheck aria-label="Seen" className="w-3.5 h-3.5 text-[#2684FF]" />
                      : peerOnline
                      ? <CheckCheck aria-label="Delivered" className="w-3.5 h-3.5 text-[var(--bc-text-secondary)]" />
                      : <Check aria-label="Sent" className="w-3.5 h-3.5 text-[var(--bc-text-secondary)]" />
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="px-4 py-2 text-xs text-[#EF5350] bg-[#EF5350]/10 border-t border-[#EF5350]/20">
          {error}
        </div>
      )}

      {canMakeDeal && showHireHint && !showHireForm && (
        <div className="pointer-events-auto absolute bottom-[5.2rem] left-3 z-10 w-80 max-w-[calc(100%-1.5rem)] rounded-2xl border-2 border-[#2684FF]/50 bg-[var(--bc-bg-secondary)] px-5 py-4 text-base font-bold text-[var(--bc-text-primary)] shadow-2xl">
          <button type="button" onClick={() => setShowHireHint(false)} aria-label="Close safety reminder" className="absolute right-2 top-2 rounded-lg p-1 text-[var(--bc-text-secondary)] hover:bg-[var(--bc-bg-elevated)] hover:text-[var(--bc-text-primary)]"><X className="h-4 w-4" /></button>
          <p className="pr-5">Never deal with a worker without letting us know.</p>
          <p className="mt-1 text-xs font-normal text-[var(--bc-text-secondary)]">Use the Hire Worker button for a secure request. We wont be responsible for any issues that may arise.</p>
          <ArrowDown className="absolute -bottom-8 left-14 h-9 w-9 stroke-[3] text-[#2684FF]" aria-hidden="true" />
        </div>
      )}

      {canMakeDeal && isCustomer && acceptedHireMessage && showCompletionPrompt && (
        <div onClick={() => setCompletionSubmitting(true)} className="absolute bottom-[5.2rem] left-3 right-3 z-20 rounded-2xl border-2 border-[#00B96B]/50 bg-[var(--bc-bg-secondary)] px-5 py-4 shadow-2xl">
          <p className="text-base font-bold text-[var(--bc-text-primary)]">Let us know when your work is done.</p>
          {completionSubmitting && <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#00B96B]"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving your response...</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={async () => { if (acceptedHireMessage) { const reportId = await reportWorkCompleted({ conversationId: conversation.id, requestId: acceptedHireMessage.id, jobId: conversation.jobId, customerId: conversation.customerId, customerName: conversation.customerName, professionalId: conversation.professionalId, professionalName: conversation.professionalName, workDetails: acceptedHireMessage.hireDetails || '', amount: acceptedHireMessage.offerAmount || 0, scheduledTime: acceptedHireMessage.hireDateTime || '', rating: 0 }); setCompletionReportId(reportId); setCompletionHireToRate(acceptedHireMessage); } if (completionPromptKey) sessionStorage.setItem(completionPromptKey, 'shown'); setShowCompletionPrompt(false); setShowRatingPrompt(true); }} className="rounded-xl bg-[#00B96B] px-3 py-2 text-xs font-semibold text-white">Yes, my work is done</button>
            <button type="button" onClick={() => { if (completionSnoozeKey) sessionStorage.setItem(completionSnoozeKey, String(Date.now() + 5 * 60 * 1000)); setShowCompletionPrompt(false); }} className="rounded-xl border border-[var(--bc-border)] px-3 py-2 text-xs font-semibold text-[var(--bc-text-secondary)]">No, it’s not done</button>
          </div>
        </div>
      )}

      {showRatingPrompt && completionHireToRate && (
        <div className="absolute bottom-[5.2rem] left-3 right-3 z-30 rounded-2xl border-2 border-[#F5B942]/50 bg-[var(--bc-bg-secondary)] px-5 py-4 shadow-2xl">
          <p className="text-base font-bold text-[var(--bc-text-primary)]">Rate the worker</p>
          <p className="mt-1 text-xs text-[var(--bc-text-secondary)]">How was the completed work?</p>
          <div className="mt-3 flex gap-1.5">{[1, 2, 3, 4, 5].map((rating) => <button key={rating} type="button" onClick={() => setSelectedRating(rating)} className={`text-2xl ${rating <= selectedRating ? 'text-[#F5B942]' : 'text-[var(--bc-border)]'}`}>★</button>)}</div>
          <button type="button" disabled={!selectedRating} onClick={async () => { if (completionReportId) { await updateWorkCompletionRating(completionReportId, selectedRating); setCustomerCompletionReports((reports) => reports.map((report) => report.id === completionReportId ? { ...report, rating: selectedRating } : report)); } setShowRatingPrompt(false); setCompletionHireToRate(null); }} className="mt-3 rounded-xl bg-[#F5B942] px-4 py-2 text-xs font-semibold text-black disabled:opacity-50">Submit rating</button>
        </div>
      )}

      {/* Composer */}
      {canMakeDeal && showHireForm && (
        <form onSubmit={handleHireSubmit} className="absolute bottom-[4.5rem] left-0 right-0 z-20 max-h-[70%] space-y-2 overflow-y-auto border-t border-[var(--bc-border)] bg-[var(--bc-bg-secondary)] px-3 py-3 shadow-2xl">
          <p className="text-xs font-semibold text-[var(--bc-text-primary)]">Hire this worker</p>
          <textarea required value={hireDetails} onChange={(e) => setHireDetails(e.target.value)} placeholder="Describe the work" className="bc-input min-h-20 w-full" />
          <div className="text-xs text-[var(--bc-text-secondary)]">The work day (today only)
            <div className="mt-1 rounded-xl border border-[#2684FF] bg-[#2684FF]/15 px-3 py-2 text-sm font-semibold text-[#4DA3FF]">
              {currentHireDayLabel}
            </div>
          </div>
          <label className="block text-xs text-[var(--bc-text-secondary)]">Time
            <CustomSelect
              value={hireTime}
              onChange={setHireTime}
              options={hireTimeOptions}
              placeholder="Select a time"
              ariaLabel="Select work time"
              className="mt-1 w-full"
            />
          </label>
          <input required type="number" min="0.01" max="1000000" step="0.01" value={offerAmount} onChange={(e) => setOfferAmount(e.target.value)} placeholder="Amount in EUR" className="bc-input w-full" />
          <button type="button" disabled className="w-full rounded-xl border border-[var(--bc-border)] px-3 py-2 text-xs text-[var(--bc-text-secondary)] opacity-70">Payment — Coming soon</button>
          <button type="submit" disabled={sending || !offerAmount || !hireDetails.trim() || !hireDay || !hireTime} className="bc-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-50">
            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
            {sending ? 'Sending hire request...' : 'Send hire request'}
          </button>
        </form>
      )}
      {!chatIsClosed && jobStatusResolved ? (<form
        onSubmit={handleSend}
        className="flex items-center gap-2 px-3 py-2.5 border-t border-[var(--bc-border)] bg-[var(--bc-bg-secondary)] shrink-0 safe-bottom"
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={handleImagePick}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploadingImage || chatIsClosed}
          aria-label={t('Attach image')}
          className="min-w-[44px] min-h-[44px] rounded-xl text-[var(--bc-text-secondary)] hover:text-[#4DA3FF] hover:bg-[var(--bc-bg-elevated)] transition-colors cursor-pointer shrink-0 flex items-center justify-center"
        >
          {uploadingImage ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ImageIcon className="w-4 h-4" />
          )}
        </button>
        {canMakeDeal && (
          <button type="button" onClick={() => { setShowHireForm((open) => !open); setShowHireHint(false); }} aria-label="Hire worker" title="Hire worker" className={`min-w-[44px] min-h-[44px] rounded-xl transition-colors cursor-pointer shrink-0 flex items-center justify-center ${showHireForm ? 'text-[#00B96B] bg-[var(--bc-bg-elevated)]' : 'text-[var(--bc-text-secondary)] hover:text-[#00B96B] hover:bg-[var(--bc-bg-elevated)]'}`}><Handshake className="w-5 h-5" /></button>
        )}
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={chatIsClosed}
          placeholder={t('Write a message...')}
          className="bc-input flex-1 min-w-0"
        />
        <button
          type="submit"
          disabled={sending || chatIsClosed || !text.trim()}
          aria-label={t('Send message')}
          className="bc-btn-primary inline-flex items-center justify-center w-11 h-11 rounded-xl disabled:opacity-45 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>) : (
        <div className="border-t border-[var(--bc-border)] bg-[var(--bc-bg-secondary)] px-4 py-3 text-center safe-bottom">
          <p className="text-xs font-semibold text-[var(--bc-text-primary)]">{jobStatusResolved ? 'This job is completed' : 'Checking job status...'}</p>
          {jobStatusResolved && <p className="mt-0.5 text-[11px] text-[var(--bc-text-secondary)]">This conversation is closed. Start a new job to contact each other again.</p>}
        </div>
      )}
    </div>
  );
}
