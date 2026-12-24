import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { getPlatformSettings, listServiceCategories } from '../services/admin/adminService';
import {
  ensureConversation,
  markConversationRead,
  subscribeUserConversations,
} from '../services/chat/chatService';
import {
  markNotificationRead,
  subscribeNotifications,
} from '../services/notifications/notificationService';
import {
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_SERVICE_CATEGORIES,
} from '../config/marketplace';
import {
  Conversation,
  NotificationItem,
  PlatformSettings,
  ServiceCategory,
} from '../types/marketplace';

export interface FloatingChatWindowState {
  conversationId: string;
  minimized: boolean;
}

export type PendingAuthIntent =
  | { type: 'navigate'; path: string }
  | {
      type: 'open_chat';
      customerId?: string;
      customerName?: string;
      customerPhoto?: string;
      professionalId?: string;
      professionalName?: string;
      professionalPhoto?: string;
      jobId?: string;
      fallbackPath?: string;
    };

const AUTH_INTENT_STORAGE_KEY = 'blue_collor_pending_auth_intent';

function readStoredIntent(): PendingAuthIntent | null {
  try {
    const raw = sessionStorage.getItem(AUTH_INTENT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingAuthIntent;
  } catch {
    return null;
  }
}

function writeStoredIntent(intent: PendingAuthIntent | null) {
  try {
    if (!intent) {
      sessionStorage.removeItem(AUTH_INTENT_STORAGE_KEY);
    } else {
      sessionStorage.setItem(AUTH_INTENT_STORAGE_KEY, JSON.stringify(intent));
    }
  } catch {
    // ignore storage errors
  }
}

interface MarketplaceContextValue {
  categories: ServiceCategory[];
  settings: PlatformSettings;
  conversations: Conversation[];
  conversationsReady: boolean;
  notifications: NotificationItem[];
  unreadMessagesCount: number;
  unreadNotificationsCount: number;
  openChatWindows: FloatingChatWindowState[];
  activeMobileConversationId: string | null;
  setActiveMobileConversationId: (id: string | null) => void;
  loginModalOpen: boolean;
  pendingAuthIntent: PendingAuthIntent | null;
  openLoginRequiredModal: (intent?: PendingAuthIntent) => void;
  closeLoginRequiredModal: (clearIntent?: boolean) => void;
  consumePendingAuthIntent: () => PendingAuthIntent | null;
  clearPendingAuthIntent: () => void;
  openChatWithParticipant: (params: {
    customerId: string;
    customerName: string;
    customerPhoto?: string;
    professionalId: string;
    professionalName: string;
    professionalPhoto?: string;
    jobId?: string;
  }) => Promise<Conversation | null>;
  openExistingConversation: (conversationId: string) => void;
  toggleMinimizeChatWindow: (conversationId: string) => void;
  closeChatWindow: (conversationId: string) => void;
  markNotifRead: (id: string) => Promise<void>;
  refreshMarketplaceConfig: () => Promise<void>;
}

const MarketplaceContext = createContext<MarketplaceContextValue | undefined>(undefined);

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const { firebaseUser, authReady } = useAuth();
  const [categories, setCategories] = useState<ServiceCategory[]>(DEFAULT_SERVICE_CATEGORIES);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsReady, setConversationsReady] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [openChatWindows, setOpenChatWindows] = useState<FloatingChatWindowState[]>([]);
  const [activeMobileConversationId, setActiveMobileConversationId] = useState<string | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [pendingAuthIntent, setPendingAuthIntent] = useState<PendingAuthIntent | null>(() =>
    readStoredIntent()
  );

  const refreshMarketplaceConfig = useCallback(async () => {
    const [cats, platSettings] = await Promise.all([
      listServiceCategories(),
      getPlatformSettings(),
    ]);
    setCategories(cats);
    setSettings(platSettings);
  }, []);

  useEffect(() => {
    void refreshMarketplaceConfig();
  }, [refreshMarketplaceConfig]);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) {
      setConversations([]);
      setConversationsReady(false);
      setNotifications([]);
      setOpenChatWindows([]);
      setActiveMobileConversationId(null);
      return;
    }

    const unsubConvs = subscribeUserConversations(firebaseUser.uid, (items) => {
      setConversations(items);
      setConversationsReady(true);
    });
    const unsubNotifs = subscribeNotifications(firebaseUser.uid, setNotifications);
    return () => {
      unsubConvs();
      unsubNotifs();
    };
  }, [authReady, firebaseUser?.uid]);

  const openLoginRequiredModal = useCallback((intent?: PendingAuthIntent) => {
    if (intent) {
      setPendingAuthIntent(intent);
      writeStoredIntent(intent);
    }
    setLoginModalOpen(true);
  }, []);

  const clearPendingAuthIntent = useCallback(() => {
    setPendingAuthIntent(null);
    writeStoredIntent(null);
  }, []);

  const closeLoginRequiredModal = useCallback(
    (clearIntent = true) => {
      setLoginModalOpen(false);
      if (clearIntent) {
        clearPendingAuthIntent();
      }
    },
    [clearPendingAuthIntent]
  );

  const consumePendingAuthIntent = useCallback(() => {
    const current = pendingAuthIntent ?? readStoredIntent();
    setPendingAuthIntent(null);
    writeStoredIntent(null);
    return current;
  }, [pendingAuthIntent]);

  const openExistingConversation = useCallback(
    (conversationId: string) => {
      setActiveMobileConversationId(conversationId);
      setOpenChatWindows((prev) => {
        const exists = prev.find((w) => w.conversationId === conversationId);
        if (exists) {
          return prev.map((w) =>
            w.conversationId === conversationId ? { ...w, minimized: false } : w
          );
        }
        const next = [...prev, { conversationId, minimized: false }];
        return next.slice(-3); // Max 3 simultaneous desktop chat drawers
      });
      if (firebaseUser?.uid) {
        void markConversationRead(conversationId, firebaseUser.uid);
      }
    },
    [firebaseUser?.uid]
  );

  const openChatWithParticipant = useCallback(
    async (params: {
      customerId: string;
      customerName: string;
      customerPhoto?: string;
      professionalId: string;
      professionalName: string;
      professionalPhoto?: string;
      jobId?: string;
    }) => {
      const currentUid = firebaseUser?.uid;
      if (!currentUid) return null;

      const customerId = (params.customerId || '').trim();
      const professionalId = (params.professionalId || '').trim();

      if (currentUid !== customerId && currentUid !== professionalId) {
        console.error('openChatWithParticipant UID mismatch:', {
          currentUid,
          customerId,
          professionalId,
          params,
        });
        return null;
      }

      const conv = await ensureConversation({
        ...params,
        customerId,
        professionalId,
      });
      openExistingConversation(conv.id);
      return conv;
    },
    [firebaseUser?.uid, openExistingConversation]
  );

  const toggleMinimizeChatWindow = useCallback((conversationId: string) => {
    setOpenChatWindows((prev) =>
      prev.map((w) =>
        w.conversationId === conversationId ? { ...w, minimized: !w.minimized } : w
      )
    );
  }, []);

  const closeChatWindow = useCallback((conversationId: string) => {
    setOpenChatWindows((prev) => prev.filter((w) => w.conversationId !== conversationId));
  }, []);

  const markNotifRead = useCallback(async (id: string) => {
    await markNotificationRead(id);
  }, []);

  const unreadMessagesCount = conversations.reduce((acc, c) => {
    const uid = firebaseUser?.uid;
    if (!uid || !c.unreadBy) return acc;
    return acc + (Number(c.unreadBy[uid]) || 0);
  }, 0);

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  return (
    <MarketplaceContext.Provider
      value={{
        categories,
        settings,
        conversations,
        conversationsReady,
        notifications,
        unreadMessagesCount,
        unreadNotificationsCount,
        openChatWindows,
        activeMobileConversationId,
        setActiveMobileConversationId,
        loginModalOpen,
        pendingAuthIntent,
        openLoginRequiredModal,
        closeLoginRequiredModal,
        consumePendingAuthIntent,
        clearPendingAuthIntent,
        openChatWithParticipant,
        openExistingConversation,
        toggleMinimizeChatWindow,
        closeChatWindow,
        markNotifRead,
        refreshMarketplaceConfig,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used inside MarketplaceProvider');
  return ctx;
}
