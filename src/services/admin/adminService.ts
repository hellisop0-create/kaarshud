import {
  addDoc,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import {
  AccountStatus,
  AdminLog,
  Booking,
  ChatMessage,
  JobRequest,
  LevelUpgradeRequest,
  PlatformSettings,
  ProfessionalProfile,
  ProfessionalStatus,
  Quote,
  Review,
  ServiceCategory,
  UserAccount,
  WorkCompletionReport,
} from '../../types/marketplace';
import { DEFAULT_PLATFORM_SETTINGS, DEFAULT_SERVICE_CATEGORIES } from '../../config/marketplace';
import { createNotification } from '../notifications/notificationService';
import { resolveStorageFileUrl } from '../firebase/storage';
import { sanitizeText } from '../../utils/validation';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getApps } from 'firebase/app';

export async function adminListWorkCompletionReports(): Promise<WorkCompletionReport[]> {
  const snap = await getDocs(query(collection(db, 'workCompletionReports'), orderBy('createdAt', 'desc'), limit(100)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkCompletionReport, 'id'>) }));
}

export async function adminSendTestBroadcast(title: string, body: string): Promise<{ users: number; tokens: number }> {
  const result = await httpsCallable<{ title: string; body: string }, { users: number; tokens: number }>(
    getFunctions(getApps()[0]), 'sendTestBroadcast'
  )({ title, body });
  return result.data;
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const path = 'platformSettings/marketplace';
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'marketplace'));
    if (!snap.exists()) return DEFAULT_PLATFORM_SETTINGS;
    return { id: snap.id, ...(snap.data() as Omit<PlatformSettings, 'id'>) };
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

export async function listServiceCategories(): Promise<ServiceCategory[]> {
  const path = 'serviceCategories';
  try {
    const q = query(collection(db, path), orderBy('displayOrder', 'asc'), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) return DEFAULT_SERVICE_CATEGORIES;
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ServiceCategory, 'id'>),
    }));
  } catch {
    return DEFAULT_SERVICE_CATEGORIES;
  }
}

export async function logAdminAction(params: {
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}): Promise<void> {
  const path = 'adminLogs';
  try {
    await addDoc(collection(db, path), {
      adminId: params.adminId,
      adminEmail: sanitizeText(params.adminEmail, 180),
      action: sanitizeText(params.action, 100),
      targetType: sanitizeText(params.targetType, 60),
      targetId: sanitizeText(params.targetId, 128),
      details: sanitizeText(params.details, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminListUsers(): Promise<UserAccount[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => d.data() as UserAccount);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListProfessionals(): Promise<ProfessionalProfile[]> {
  const path = 'professionals';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return Promise.all(snap.docs.map(async (d) => {
      const profile = d.data() as Omit<ProfessionalProfile, 'id'>;
      const certificates = await Promise.all(
        (profile.certificates || []).map((url) => resolveStorageFileUrl(url).catch(() => url))
      );
      const insuranceDocUrl = profile.insuranceDocUrl
        ? await resolveStorageFileUrl(profile.insuranceDocUrl).catch(() => profile.insuranceDocUrl)
        : '';
      return { id: d.id, ...profile, certificates, insuranceDocUrl };
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListJobs(): Promise<JobRequest[]> {
  const path = 'jobs';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JobRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListQuotes(): Promise<Quote[]> {
  const path = 'quotes';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Quote, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListBookings(): Promise<Booking[]> {
  const path = 'bookings';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Booking, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListDealOffers(): Promise<ChatMessage[]> {
  const path = 'conversations/*/messages';
  try {
    const snap = await getDocs(query(collectionGroup(db, 'messages'), where('type', 'in', ['offer', 'hire_request']), limit(500)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
      .sort((a, b) => {
        const aTime = a.createdAt && 'toDate' in a.createdAt ? a.createdAt.toDate().getTime() : 0;
        const bTime = b.createdAt && 'toDate' in b.createdAt ? b.createdAt.toDate().getTime() : 0;
        return bTime - aTime;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListReviews(): Promise<Review[]> {
  const path = 'reviews';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListPromotionRequests(): Promise<LevelUpgradeRequest[]> {
  const path = 'levelUpgradeRequests';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LevelUpgradeRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListLogs(): Promise<AdminLog[]> {
  const path = 'adminLogs';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(60)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLog, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserStatus(params: {
  userId: string;
  accountStatus: AccountStatus;
  adminId: string;
  adminEmail: string;
}): Promise<void> {
  const path = `users/${params.userId}`;
  try {
    await updateDoc(doc(db, 'users', params.userId), {
      accountStatus: params.accountStatus,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: `USER_${params.accountStatus.toUpperCase()}`,
      targetType: 'user',
      targetId: params.userId,
      details: `Changed account status to ${params.accountStatus}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminReviewProfessional(params: {
  profId: string;
  status: ProfessionalStatus;
  rejectionReason?: string;
  adminId: string;
  adminEmail: string;
}): Promise<void> {
  const path = `professionals/${params.profId}`;
  try {
    await updateDoc(doc(db, 'professionals', params.profId), {
      status: params.status,
      rejectionReason: sanitizeText(params.rejectionReason || '', 500),
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      userId: params.profId,
      type: `professional_${params.status}`,
      title:
        params.status === 'approved'
          ? 'Professional Application Approved'
          : params.status === 'rejected'
          ? 'Application Requires Updates'
          : `Account Status: ${params.status}`,
      body:
        params.status === 'approved'
          ? 'Welcome to Kaarshud! Your profile is now live and eligible for nearby jobs and quotes.'
          : params.rejectionReason || `Your professional status was updated to ${params.status}.`,
      link: '/professional',
    });
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: `PROFESSIONAL_${params.status.toUpperCase()}`,
      targetType: 'professional',
      targetId: params.profId,
      details: params.rejectionReason || `Set professional status to ${params.status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminReviewPromotion(params: {
  request: LevelUpgradeRequest;
  decision: 'approved' | 'rejected';
  rejectionReason?: string;
  adminId: string;
  adminEmail: string;
}): Promise<void> {
  const reqPath = `levelUpgradeRequests/${params.request.id}`;
  try {
    await updateDoc(doc(db, 'levelUpgradeRequests', params.request.id), {
      status: params.decision,
      rejectionReason: sanitizeText(params.rejectionReason || '', 500),
      reviewedBy: params.adminId,
      updatedAt: serverTimestamp(),
    });

    if (params.decision === 'approved') {
      await updateDoc(doc(db, 'professionals', params.request.professionalId), {
        level: params.request.requestedLevel,
        updatedAt: serverTimestamp(),
      });
    }

    await createNotification({
      userId: params.request.professionalId,
      type: `promotion_${params.decision}`,
      title:
        params.decision === 'approved'
          ? `Promoted to Level ${params.request.requestedLevel}`
          : 'Promotion Request Declined',
      body:
        params.decision === 'approved'
          ? `Congratulations! Admin verified your achievements and upgraded your profile to Level ${params.request.requestedLevel}.`
          : params.rejectionReason || 'Your level promotion request was declined by an administrator.',
      link: '/professional',
    });

    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: `PROMOTION_${params.decision.toUpperCase()}`,
      targetType: 'levelUpgradeRequest',
      targetId: params.request.id,
      details:
        params.decision === 'approved'
          ? `Promoted ${params.request.professionalName} to Level ${params.request.requestedLevel}`
          : params.rejectionReason || 'Declined promotion request',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, reqPath);
  }
}

export async function adminSaveCategory(params: {
  category: Omit<ServiceCategory, 'updatedAt'>;
  adminId: string;
  adminEmail: string;
}): Promise<void> {
  const path = `serviceCategories/${params.category.slug}`;
  try {
    await setDoc(doc(db, 'serviceCategories', params.category.slug), {
      name: sanitizeText(params.category.name, 80),
      slug: params.category.slug,
      description: sanitizeText(params.category.description || '', 300),
      iconName: sanitizeText(params.category.iconName || 'Wrench', 40),
      active: Boolean(params.category.active),
      popular: Boolean(params.category.popular),
      displayOrder: Number(params.category.displayOrder) || 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  // Logging should not make a successful category write appear to fail.
  try {
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'CATEGORY_SAVED',
      targetType: 'serviceCategory',
      targetId: params.category.slug,
      details: `Saved category "${params.category.name}"`,
    });
  } catch (error) {
    console.warn('Category saved, but admin activity log failed.', error);
  }
}

export async function adminSavePlatformSettings(params: {
  settings: Omit<PlatformSettings, 'id' | 'updatedAt'>;
  adminId: string;
  adminEmail: string;
}): Promise<void> {
  const path = 'platformSettings/marketplace';
  try {
    await setDoc(doc(db, 'platformSettings', 'marketplace'), {
      defaultMatchingRadiusKm: Math.min(5, Math.max(1, params.settings.defaultMatchingRadiusKm)),
      maxMatchingRadiusKm: Math.min(5, Math.max(1, params.settings.maxMatchingRadiusKm)),
      levelThresholds: params.settings.levelThresholds,
      supportedAreas: params.settings.supportedAreas.slice(0, 50),
      paymentProviderConfigured: Boolean(params.settings.paymentProviderConfigured),
      updatedBy: params.adminId,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'SETTINGS_UPDATED',
      targetType: 'platformSettings',
      targetId: 'marketplace',
      details: `Updated matching radius (${params.settings.defaultMatchingRadiusKm}km-${params.settings.maxMatchingRadiusKm}km) & level thresholds`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminSeedDefaultCategories(adminId: string, adminEmail: string): Promise<void> {
  for (const cat of DEFAULT_SERVICE_CATEGORIES) {
    await adminSaveCategory({
      category: cat,
      adminId,
      adminEmail,
    });
  }
}

export async function adminCheckDuplicateRequests(professionalId: string): Promise<boolean> {
  const q = query(
    collection(db, 'levelUpgradeRequests'),
    where('professionalId', '==', professionalId),
    where('status', '==', 'pending'),
    limit(1)
  );
  const snap = await getDocs(q);
  return !snap.empty;
}
