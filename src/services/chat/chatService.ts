import {
  addDoc,
  arrayUnion,
  writeBatch,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
  increment,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import { ChatMessage, Conversation } from '../../types/marketplace';
import { sanitizeText, VALIDATION_LIMITS } from '../../utils/validation';
import { createNotification } from '../notifications/notificationService';
import { getJobStatus } from '../jobs/jobService';

export function buildConversationId(customerId: string, professionalId: string, jobId?: string): string {
  const participants = [customerId, professionalId].sort().join('__');
  return `${participants}${jobId ? `__job_${jobId}` : ''}`;
}

function normalizeParticipantName(rawName: string | undefined, fallback: string): string {
  const cleaned = sanitizeText(rawName || '', 100).trim();
  return cleaned.length >= 2 ? cleaned : fallback;
}

export async function ensureConversation(params: {
  customerId: string;
  customerName: string;
  customerPhoto?: string;
  professionalId: string;
  professionalName: string;
  professionalPhoto?: string;
  jobId?: string;
}): Promise<Conversation> {
  const convId = buildConversationId(params.customerId, params.professionalId, params.jobId);
  const path = `conversations/${convId}`;
  try {
    const ref = doc(db, 'conversations', convId);

    const safeCustomerName = normalizeParticipantName(params.customerName, 'Customer');
    const safeProfessionalName = normalizeParticipantName(params.professionalName, 'Professional');
    const cleanCustomerPhoto = sanitizeText(params.customerPhoto || '', 1000).trim();
    const cleanProfessionalPhoto = sanitizeText(params.professionalPhoto || '', 1000).trim();
    const cleanJobId = (params.jobId || '').trim();
    let jobTitle = '';
    if (cleanJobId) {
      const jobSnap = await getDoc(doc(db, 'jobs', cleanJobId));
      jobTitle = String(jobSnap.data()?.title || '').trim();
    }

    const payload: Record<string, unknown> = {
      participantIds: [params.customerId, params.professionalId],
      customerId: params.customerId,
      customerName: safeCustomerName,
      professionalId: params.professionalId,
      professionalName: safeProfessionalName,
      lastMessage: 'Conversation started',
      lastMessageAt: serverTimestamp(),
      unreadBy: {
        [params.customerId]: 0,
        [params.professionalId]: 0,
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      status: 'active',
    };

    if (cleanCustomerPhoto) {
      payload.customerPhoto = cleanCustomerPhoto;
    }
    if (cleanProfessionalPhoto) {
      payload.professionalPhoto = cleanProfessionalPhoto;
    }
    if (cleanJobId) {
      payload.jobId = cleanJobId;
      if (jobTitle) payload.jobTitle = jobTitle;
    }
    await setDoc(ref, payload, { merge: true });
    const created = await getDoc(ref);
    return { id: created.id, ...(created.data() as Omit<Conversation, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserConversations(
  userId: string,
  onData: (conversations: Conversation[]) => void
): Unsubscribe {
  const path = 'conversations';
  const orderedQuery = query(
    collection(db, path),
    where('participantIds', 'array-contains', userId),
    orderBy('lastMessageAt', 'desc'),
    limit(30)
  );
  // Keep the inbox usable while a newly-added composite index is propagating.
  // The fallback is deliberately limited and sorted locally below.
  const fallbackQuery = query(
    collection(db, path),
    where('participantIds', 'array-contains', userId),
    limit(30)
  );
  let fallbackStarted = false;
  const handleSnapshotError = (error: unknown) => {
    if (!fallbackStarted && error instanceof Error && /index|failed-precondition/i.test(error.message)) {
      fallbackStarted = true;
      return onSnapshot(fallbackQuery, (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Conversation, 'id'>),
        }));
        list.sort((a, b) => timestampMillis(b.lastMessageAt) - timestampMillis(a.lastMessageAt));
        void hydrateConversationJobTitles(list, onData);
      }, (fallbackError) => handleFirestoreError(fallbackError, OperationType.LIST, path));
    }
    handleFirestoreError(error, OperationType.LIST, path);
  };
  return onSnapshot(
    orderedQuery,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Conversation, 'id'>),
      }));
      void hydrateConversationJobTitles(list, onData);
    },
    handleSnapshotError
  );
}

async function hydrateConversationJobTitles(
  conversations: Conversation[],
  onData: (conversations: Conversation[]) => void,
): Promise<void> {
  const hydrated = await Promise.all(conversations.map(async (conversation) => {
    if (conversation.jobTitle || !conversation.jobId) return conversation;
    try {
      const jobSnap = await getDoc(doc(db, 'jobs', conversation.jobId));
      const title = String(jobSnap.data()?.title || '').trim();
      return title ? { ...conversation, jobTitle: title } : conversation;
    } catch { return conversation; }
  }));
  onData(hydrated);
}

function timestampMillis(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  if (value instanceof Date) return value.getTime();
  return 0;
}

export function subscribeConversationMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  // Avoid ordering directly in Firestore: a pending serverTimestamp can have a
  // null createdAt briefly, which makes the just-sent message disappear from
  // the ordered snapshot before the server timestamp resolves.
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessage, 'id'>),
      }));
      list.sort((a, b) => timestampMillis(a.createdAt) - timestampMillis(b.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function listAcceptedHireRequestsForUser(userId: string): Promise<Array<{ message: ChatMessage; conversation: Conversation }>> {
  const conversationsSnap = await getDocs(query(collection(db, 'conversations'), where('participantIds', 'array-contains', userId), limit(30)));
  const results: Array<{ message: ChatMessage; conversation: Conversation }> = [];
  for (const conversationDoc of conversationsSnap.docs) {
    const conversation = { id: conversationDoc.id, ...(conversationDoc.data() as Omit<Conversation, 'id'>) };
    if (conversation.professionalId !== userId) continue;
    const messagesSnap = await getDocs(query(collection(db, `conversations/${conversation.id}/messages`), where('type', '==', 'hire_request'), limit(50)));
    messagesSnap.docs.forEach((messageDoc) => {
      const message = { id: messageDoc.id, ...(messageDoc.data() as Omit<ChatMessage, 'id'>) };
      if (message.offerStatus === 'accepted') results.push({ message, conversation });
    });
  }
  return results;
}

export async function sendChatMessage(params: {
  conversation: Conversation;
  senderId: string;
  senderName: string;
  text?: string;
  imageUrl?: string;
  offerAmount?: number;
  hireDetails?: string;
  hireDateTime?: string;
}): Promise<void> {
  const convId = params.conversation.id;
  const msgPath = `conversations/${convId}/messages`;
  try {
    const cleanText = sanitizeText(params.text || '', VALIDATION_LIMITS.chatMessageMax);
    const isOffer = params.offerAmount !== undefined;
    const isHireRequest = Boolean(params.hireDetails && params.hireDateTime && isOffer);
    if (!cleanText && !params.imageUrl && !isOffer) return;
    if (isOffer && (!Number.isFinite(params.offerAmount) || params.offerAmount! <= 0 || params.offerAmount! > 1000000)) {
      throw new Error('Offer amount must be between €0.01 and €1,000,000.');
    }
    if (isOffer && params.conversation.jobId) {
      const jobStatus = await getJobStatus(params.conversation.jobId);
      if (!jobStatus || !['open', 'quoted', 'booked'].includes(jobStatus)) {
        throw new Error('This job is already completed or closed. Start a new job to make another deal.');
      }
    }

    const otherParticipant = params.conversation.participantIds.find(
      (id) => id !== params.senderId
    );

    await addDoc(collection(db, msgPath), {
      conversationId: convId,
      senderId: params.senderId,
      senderName: normalizeParticipantName(params.senderName, 'User'),
      text: cleanText,
      imageUrl: params.imageUrl || '',
      ...(isOffer ? {
        ...(params.conversation.jobId ? { jobId: params.conversation.jobId } : {}),
        type: isHireRequest ? 'hire_request' : 'offer',
        offerAmount: params.offerAmount,
        offerCurrency: 'EUR',
        offerStatus: 'pending',
        offerCustomerName: params.conversation.customerName,
        offerProfessionalName: params.conversation.professionalName,
        ...(isHireRequest ? {
          hireDetails: sanitizeText(params.hireDetails || '', 2000),
          hireDateTime: sanitizeText(params.hireDateTime || '', 80),
          paymentStatus: 'coming_soon',
        } : {}),
      } : {}),
      readBy: [params.senderId],
      seenBy: [],
      createdAt: serverTimestamp(),
    });

    if (otherParticipant && isOffer) {
      await createNotification({
        userId: otherParticipant,
        type: isHireRequest ? 'hire_request' : 'deal_offer',
        title: isHireRequest ? 'New deal offer' : 'New price offer',
        body: `${params.senderName} offered €${params.offerAmount!.toFixed(2)}${params.hireDetails ? ` for ${params.hireDetails}` : ''}.`,
        link: '/chats',
      });
    }

    const summary = isOffer
      ? `${isHireRequest ? 'Hire request' : 'Price offer'}: €${params.offerAmount!.toFixed(2)}`
      : cleanText ? cleanText.slice(0, 120) : 'Sent an image';
    const convUpdate: Record<string, unknown> = {
      lastMessage: summary,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (otherParticipant) {
      convUpdate[`unreadBy.${otherParticipant}`] = increment(1);
    }
    await updateDoc(doc(db, 'conversations', convId), convUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function respondToDealOffer(params: {
  conversation: Conversation;
  messageId: string;
  userId: string;
  decision: 'accepted' | 'rejected';
}): Promise<void> {
  const { conversation, messageId, userId, decision } = params;
  const otherParticipant = conversation.participantIds.find((id) => id !== userId);
  const messagePath = `conversations/${conversation.id}/messages/${messageId}`;
  try {
    if (conversation.jobId) {
      const jobStatus = await getJobStatus(conversation.jobId);
      if (!jobStatus || !['open', 'quoted', 'booked'].includes(jobStatus)) {
        throw new Error('This job is already completed or closed.');
      }
    }
    await updateDoc(doc(db, messagePath), {
      offerStatus: decision,
      respondedAt: serverTimestamp(),
      readBy: arrayUnion(userId),
    });
    const summary = decision === 'accepted' ? 'Price offer accepted' : 'Price offer declined';
    const original = (await getDoc(doc(db, messagePath))).data() as Partial<ChatMessage> | undefined;
    if (original?.type === 'hire_request' && otherParticipant) {
      const responderIsProfessional = conversation.professionalId === userId;
      const actionPast = decision === 'accepted' ? 'accepted' : 'declined';
      const actorLabel = responderIsProfessional ? 'Worker' : 'Client';
      await createNotification({
        userId: otherParticipant,
        type: decision === 'accepted' ? 'hire_accepted' : 'hire_declined',
        title: decision === 'accepted' ? `${actorLabel} accepted your deal` : `${actorLabel} declined your deal`,
        body: decision === 'accepted'
          ? `${actorLabel} ${actionPast} your deal offer.`
          : `${actorLabel} declined your deal offer.`,
        link: '/chats',
      });
    }
    const update: Record<string, unknown> = {
      lastMessage: summary,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (otherParticipant) update[`unreadBy.${otherParticipant}`] = increment(1);
    await updateDoc(doc(db, 'conversations', conversation.id), update);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, messagePath);
  }
}

export async function markConversationRead(conversationId: string, userId: string, receivedMessageIds: string[] = []): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    const messagesSnap = receivedMessageIds.length
      ? null
      : await getDocs(query(collection(db, `${path}/messages`), limit(100)));
    const batch = writeBatch(db);
    if (messagesSnap) messagesSnap.docs.forEach((message) => {
      const data = message.data() as Partial<ChatMessage>;
      if (data.senderId && data.senderId !== userId && !data.seenBy?.includes(userId)) batch.update(message.ref, { seenBy: arrayUnion(userId) });
    });
    for (const messageId of receivedMessageIds) {
      batch.update(doc(db, `${path}/messages/${messageId}`), { seenBy: arrayUnion(userId) });
    }
    batch.update(doc(db, 'conversations', conversationId), {
      [`unreadBy.${userId}`]: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-blocking read receipt reset
  }
}

export async function updateConversationPresence(conversationId: string, userId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      [`presence.${userId}`]: serverTimestamp(),
    });
  } catch {
    // Presence is best-effort and must never block chat.
  }
}
