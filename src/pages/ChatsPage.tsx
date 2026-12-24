import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, MessageSquare, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocation } from 'react-router-dom';
import { useMarketplace } from '../context/MarketplaceContext';
import { useLocale } from '../context/LocaleContext';
import { ChatWindowContent } from '../components/chat/ChatWindowContent';
import { ResilientImage } from '../components/common/ResilientImage';
import { EmptyState } from '../components/common/Feedback';
import { formatRelativeTime } from '../utils/formatters';

export function ChatsPage() {
  const { t } = useLocale();
  const { firebaseUser } = useAuth();
  const {
    conversations,
    conversationsReady,
    openExistingConversation,
    activeMobileConversationId,
    setActiveMobileConversationId,
  } = useMarketplace();
  const [selectedId, setSelectedId] = useState<string | null>(activeMobileConversationId);
  const [search, setSearch] = useState('');
  const location = useLocation();

  useEffect(() => {
    if (activeMobileConversationId) {
      setSelectedId(activeMobileConversationId);
    }
  }, [activeMobileConversationId]);

  useEffect(() => {
    const conversationId = (location.state as { conversationId?: string } | null)?.conversationId;
    if (conversationId) {
      setSelectedId(conversationId);
      openExistingConversation(conversationId);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [location.state, openExistingConversation]);

  const uid = firebaseUser?.uid || '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (c.status === 'closed') return false;
      const peer = c.customerId === uid ? c.professionalName : c.customerName;
      return !q || peer.toLowerCase().includes(q) || c.lastMessage.toLowerCase().includes(q);
    });
  }, [conversations, search, uid]);

  const activeConversation =
    conversations.find((c) => c.id === selectedId) || null;

  if (!conversationsReady) {
    return <div className="flex min-h-[260px] items-center justify-center gap-2 text-sm text-[var(--bc-text-secondary)]"><Loader2 className="h-4 w-4 animate-spin" /> Loading conversations...</div>;
  }

  if (conversations.length === 0) {
    return (
      <div className="max-w-[780px] mx-auto px-4 pt-6 pb-8">
        <EmptyState
          icon={MessageSquare}
          title={t('No conversations yet')}
          description="Start a chat from any job post, quote, or professional profile to message in real time."
        />
      </div>
    );
  }

  return (
    <div className="max-w-[1120px] mx-auto px-0 md:px-6 md:py-6">
      <div className="md:bc-surface md:rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-0 md:h-[660px]">
        {/* Inbox List (Full screen on mobile when no active thread) */}
        <div
          className={`md:col-span-4 border-r border-[var(--bc-border)] flex flex-col bg-[var(--bc-bg-secondary)] ${
            activeConversation ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 border-b border-[var(--bc-border)] space-y-2.5">
            <h1 className="text-base font-semibold text-[var(--bc-text-primary)]">{t('Chats')}</h1>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--bc-text-secondary)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Search conversations...')}
                className="bc-input bc-input-icon text-xs bg-[var(--bc-bg-card)]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--bc-border)]">
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center text-[var(--bc-text-secondary)]">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bc-bg-elevated)]">
                  <Search className="h-5 w-5 text-[#2684FF]" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-[var(--bc-text-primary)]">
                  {t('No conversations found')}
                </p>
                <p className="mt-1 text-xs">
                  {t('Try a different name or message.')}
                </p>
              </div>
            ) : filtered.map((conv) => {
              const isCustomer = conv.customerId === uid;
              const peerName = isCustomer ? conv.professionalName : conv.customerName;
              const peerPhoto = isCustomer ? conv.professionalPhoto : conv.customerPhoto;
              const unread = conv.unreadBy?.[uid] || 0;
              const jobLabel = conv.jobTitle || 'General conversation';
              const active = conv.id === activeConversation?.id;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(conv.id);
                    openExistingConversation(conv.id);
                  }}
                  className={`w-full text-left px-4 py-3.5 min-h-[68px] flex items-center gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bc-bg-elevated)]'
                      : 'hover:bg-[var(--bc-bg-card)]'
                  }`}
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 border border-[var(--bc-border)]">
                    <ResilientImage
                      src={peerPhoto}
                      alt={peerName}
                      fallbackLabel={peerName.slice(0, 2)}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--bc-text-primary)] truncate">
                        {peerName}
                      </span>
                      <span className="text-[11px] text-[var(--bc-text-secondary)] shrink-0">
                        {formatRelativeTime(conv.lastMessageAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-[#4DA3FF] truncate">{peerName} &gt; {jobLabel}</p>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-[var(--bc-text-secondary)] truncate">
                        {conv.lastMessage}
                      </p>
                      {unread > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#2684FF] text-white text-[11px] font-semibold flex items-center justify-center tabular-nums shrink-0">
                          {unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Conversation Thread: full-screen on mobile with back button */}
        <div
          className={`md:col-span-8 flex flex-col min-h-0 ${
            activeConversation
              ? 'fixed inset-0 z-30 bg-[var(--bc-bg-main)] pb-16 md:static md:inset-auto md:z-auto md:pb-0'
              : 'hidden md:flex'
          }`}
        >
          {activeConversation ? (
            <ChatWindowContent
              conversation={activeConversation}
              onBack={() => {
                setSelectedId(null);
                setActiveMobileConversationId(null);
              }}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[var(--bc-text-secondary)]">
              <div className="w-12 h-12 rounded-2xl bg-[var(--bc-bg-elevated)] border border-[var(--bc-border)] flex items-center justify-center mb-3">
                <MessageSquare className="w-6 h-6 text-[#2684FF]" />
              </div>
              <p className="text-sm font-medium text-[var(--bc-text-primary)]">
                Select a conversation
              </p>
              <p className="text-xs mt-1">
                On desktop, chats also stay accessible as floating windows on the right.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
