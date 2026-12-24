import { addDoc, collection, doc, getDoc, getDocs, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { db } from './firebase/config';
import { sanitizeText } from '../utils/validation';
import { createNotification } from './notifications/notificationService';
import { updateJobStatus } from './jobs/jobService';

export async function reportWorkCompleted(params: {
  conversationId: string; requestId: string; customerId: string; customerName: string;
  professionalId: string; professionalName: string; workDetails: string;
  amount: number; scheduledTime: string; rating: number; jobId?: string;
}): Promise<string> {
  const report = await addDoc(collection(db, 'workCompletionReports'), {
    ...params,
    customerName: sanitizeText(params.customerName, 100),
    professionalName: sanitizeText(params.professionalName, 100),
    workDetails: sanitizeText(params.workDetails, 2000),
    scheduledTime: sanitizeText(params.scheduledTime, 80),
    ...(params.rating > 0 ? { rating: params.rating } : {}),
    status: 'reported_completed', createdAt: serverTimestamp(),
  });
  const conversationSnap = await getDoc(doc(db, 'conversations', params.conversationId));
  const jobId = params.jobId || conversationSnap.data()?.jobId as string | undefined;
  if (jobId) await updateJobStatus(jobId, 'completed');
  await updateDoc(doc(db, 'conversations', params.conversationId), {
    status: 'closed',
    lastMessage: 'Job completed — conversation closed',
    updatedAt: serverTimestamp(),
  });
  await createNotification({
    userId: params.customerId,
    type: 'review_worker_reminder',
    title: 'Please review the worker',
    body: 'Your work was marked done. Please rate the worker before the work day ends.',
    link: '/chats',
  }).catch(() => undefined);
  return report.id;
}

export async function listCompletionReportsForCustomer(customerId: string) {
  // Do not require a composite/indexed sort here. Older reports may also have
  // been created without a server timestamp, so sorting client-side is safer.
  const snap = await getDocs(query(collection(db, 'workCompletionReports'), where('customerId', '==', customerId), limit(100)));
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() as { requestId: string; conversationId: string; rating?: number; scheduledTime: string } }));
}

export async function updateWorkCompletionRating(reportId: string, rating: number): Promise<void> {
  await updateDoc(doc(db, 'workCompletionReports', reportId), { rating });
}

export async function listCompletionReportsForProfessional(professionalId: string) {
  const snap = await getDocs(query(collection(db, 'workCompletionReports'), where('professionalId', '==', professionalId), limit(100)));
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() as { requestId: string; amount: number; workDetails: string; scheduledTime: string; rating?: number } }));
}
