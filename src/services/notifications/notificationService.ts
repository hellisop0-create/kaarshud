import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { getToken } from 'firebase/messaging';
import { db, getMessagingIfSupported } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import { NotificationItem } from '../../types/marketplace';
import { sanitizeText } from '../../utils/validation';

// VAPID public keys are safe to expose in the browser bundle. The environment
// variable remains preferred, while this fallback keeps hosted builds working
// when the hosting provider does not inject Vite variables during build.
const DEFAULT_VAPID_KEY =
  'BAh1UgAvL4lKTW_pmxbxW_6XPMawo5yrynFbbU-4V_XCuGqelI66QyecEtmZt6joDPIoG4yAE4BSJsp5PP4l_5Y';

export async function createNotification(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
}): Promise<void> {
  const path = 'notifications';
  try {
    await addDoc(collection(db, path), {
      userId: params.userId,
      type: sanitizeText(params.type, 60),
      title: sanitizeText(params.title, 140),
      body: sanitizeText(params.body, 500),
      link: sanitizeText(params.link || '', 200),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Notifications should not break primary user flows if permission is restricted
  }
}

export function subscribeNotifications(
  userId: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  const path = 'notifications';
  const q = query(
    collection(db, path),
    where('userId', '==', userId),
    limit(25)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationItem, 'id'>),
        }));
      items.sort((a, b) => {
        const aSeconds = typeof a.createdAt === 'object' && a.createdAt && 'seconds' in a.createdAt ? Number(a.createdAt.seconds) : 0;
        const bSeconds = typeof b.createdAt === 'object' && b.createdAt && 'seconds' in b.createdAt ? Number(b.createdAt.seconds) : 0;
        return bSeconds - aSeconds;
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestPushPermissionAndToken(): Promise<{
  supported: boolean;
  token: string | null;
  reason?: string;
}> {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return { supported: false, token: null, reason: 'Browser push notifications are not supported here.' };
  }
  if (!window.isSecureContext) {
    return { supported: false, token: null, reason: 'Push notifications require HTTPS or localhost.' };
  }
  const messaging = await getMessagingIfSupported();
  if (!messaging) {
    return { supported: false, token: null, reason: 'Push messaging is not supported in this browser.' };
  }
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY || DEFAULT_VAPID_KEY;
  if (!vapidKey) {
    return {
      supported: true,
      token: null,
      reason: 'Set VITE_FIREBASE_VAPID_KEY in environment variables to enable FCM web push tokens.',
    };
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { supported: true, token: null, reason: 'Browser notification permission was denied.' };
    }
    const serviceWorkerRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration });
    return { supported: true, token };
  } catch (error) {
    return {
      supported: true,
      token: null,
      reason: error instanceof Error ? error.message : 'Unable to register push token.',
    };
  }
}

export async function savePushToken(userId: string, token: string): Promise<void> {
  await setDoc(doc(db, 'users', userId), { fcmTokens: arrayUnion(token) }, { merge: true });
}
