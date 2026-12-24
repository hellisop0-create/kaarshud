import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  addDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import {
  LevelUpgradeRequest,
  ProfessionalProfile,
  ProfessionalStatus,
} from '../../types/marketplace';
import { encodeGeohash } from '../../utils/geohash';
import { computeProfileCompletion, sanitizeText, VALIDATION_LIMITS } from '../../utils/validation';

export async function getProfessionalProfile(profId: string): Promise<ProfessionalProfile | null> {
  const path = `professionals/${profId}`;
  try {
    const snap = await getDoc(doc(db, 'professionals', profId));
    if (!snap.exists()) return null;
    const profile = { id: snap.id, ...(snap.data() as Omit<ProfessionalProfile, 'id'>) };
    // Keep the direct public profile in sync with the live counters used by Explore cards.
    const [reports, reviews, bookings] = await Promise.all([
      getDocs(query(collection(db, 'workCompletionReports'), where('professionalId', '==', profile.userId), limit(100))),
      getDocs(query(collection(db, 'reviews'), where('professionalId', '==', profile.userId), where('status', '==', 'approved'), limit(100))),
      getDocs(query(collection(db, 'bookings'), where('professionalId', '==', profile.userId), where('status', '==', 'completed'), limit(100))),
    ]);
    return {
      ...profile,
      completedJobs: Math.max(profile.completedJobs || 0, reports.size + bookings.size),
      satisfiedClients: Math.max(profile.satisfiedClients || 0, reports.size, reviews.size),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listApprovedProfessionals(options?: {
  categoryId?: string;
  limitCount?: number;
}): Promise<ProfessionalProfile[]> {
  const path = 'professionals';
  try {
    const constraints = [where('status', '==', 'approved')];
    if (options?.categoryId && options.categoryId !== 'all') {
      constraints.push(where('categoryId', '==', options.categoryId));
    }
    const q = query(
      collection(db, path),
      ...constraints,
      orderBy('averageRating', 'desc'),
      limit(options?.limitCount ?? 30)
    );
    const snap = await getDocs(q);
    const profiles = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProfessionalProfile, 'id'>),
    }));
    return await Promise.all(profiles.map(async (profile) => {
      try {
        const [reports, reviews, bookings] = await Promise.all([
          getDocs(query(collection(db, 'workCompletionReports'), where('professionalId', '==', profile.userId), limit(100))),
          getDocs(query(collection(db, 'reviews'), where('professionalId', '==', profile.userId), where('status', '==', 'approved'), limit(100))),
          getDocs(query(collection(db, 'bookings'), where('professionalId', '==', profile.userId), where('status', '==', 'completed'), limit(100))),
        ]);
        return {
          ...profile,
          completedJobs: Math.max(profile.completedJobs || 0, reports.size + bookings.size),
          satisfiedClients: Math.max(profile.satisfiedClients || 0, reports.size, reviews.size),
        };
      } catch {
        return profile;
      }
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitProfessionalApplication(params: {
  userId: string;
  fullName: string;
  photoUrl?: string;
  categoryId: string;
  categoryName: string;
  skills: string[];
  experienceYears: number;
  bio: string;
  serviceArea: string;
  country?: string;
  postcode: string;
  lat: number;
  lng: number;
  serviceAreas: string[];
  qualifications: string[];
  certificates: string[];
  insuranceDocUrl?: string;
  isResubmission?: boolean;
}): Promise<void> {
  const path = `professionals/${params.userId}`;
  try {
    const ref = doc(db, 'professionals', params.userId);
    const geohash = encodeGeohash(params.lat, params.lng);
    const profileCompletion = computeProfileCompletion({
      fullName: params.fullName,
      photoUrl: params.photoUrl,
      bio: params.bio,
      skills: params.skills,
      serviceAreas: params.serviceAreas,
      qualifications: params.qualifications,
      certificates: params.certificates,
      insuranceDocUrl: params.insuranceDocUrl,
    });

    const baseFields = {
      fullName: sanitizeText(params.fullName, VALIDATION_LIMITS.fullNameMax),
      photoUrl: sanitizeText(params.photoUrl || '', 1000),
      categoryId: params.categoryId,
      categoryName: sanitizeText(params.categoryName, 80),
      skills: params.skills.slice(0, VALIDATION_LIMITS.maxSkills).map((s) => sanitizeText(s, 60)),
      experienceYears: Math.max(0, Math.min(80, Number(params.experienceYears) || 0)),
      bio: sanitizeText(params.bio, VALIDATION_LIMITS.bioMax),
      serviceArea: sanitizeText(params.serviceArea, 120),
      country: sanitizeText(params.country || 'France', 80),
      postcode: sanitizeText(params.postcode, 20),
      lat: params.lat,
      lng: params.lng,
      geohash,
      serviceAreas: params.serviceAreas.slice(0, 20).map((s) => sanitizeText(s, 80)),
      qualifications: params.qualifications.slice(0, 20).map((s) => sanitizeText(s, 250)),
      certificates: params.certificates.slice(0, 20).map((s) => sanitizeText(s, 1000)),
      insuranceDocUrl: sanitizeText(params.insuranceDocUrl || '', 1000),
      profileCompletion,
      updatedAt: serverTimestamp(),
    };

    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (params.isResubmission && existingData.status === 'rejected') {
        await updateDoc(ref, {
          ...baseFields,
          status: 'pending',
          rejectionReason: '',
        });
      } else {
        await updateDoc(ref, baseFields);
      }
      return;
    }

    await setDoc(ref, {
      ...baseFields,
      userId: params.userId,
      status: 'pending' as ProfessionalStatus,
      rejectionReason: '',
      level: 0,
      completedJobs: 0,
      satisfiedClients: 0,
      averageRating: 0,
      reviewCount: 0,
      available: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleProfessionalAvailability(
  profId: string,
  available: boolean
): Promise<void> {
  const path = `professionals/${profId}`;
  try {
    await updateDoc(doc(db, 'professionals', profId), {
      available,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getMyLevelUpgradeRequests(
  professionalId: string
): Promise<LevelUpgradeRequest[]> {
  const path = 'levelUpgradeRequests';
  try {
    const q = query(
      collection(db, path),
      where('professionalId', '==', professionalId),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LevelUpgradeRequest, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function requestLevelUpgrade(
  profile: ProfessionalProfile
): Promise<string> {
  const path = 'levelUpgradeRequests';
  try {
    const existingPending = query(
      collection(db, path),
      where('professionalId', '==', profile.userId),
      where('status', '==', 'pending'),
      limit(1)
    );
    const pendingSnap = await getDocs(existingPending);
    if (!pendingSnap.empty) {
      throw new Error('You already have a promotion request awaiting admin approval.');
    }

    const docRef = await addDoc(collection(db, path), {
      professionalId: profile.userId,
      professionalName: profile.fullName,
      professionalPhoto: profile.photoUrl || '',
      currentLevel: profile.level,
      requestedLevel: profile.level + 1,
      satisfiedClients: profile.satisfiedClients,
      completedJobs: profile.completedJobs,
      averageRating: profile.averageRating,
      status: 'pending',
      rejectionReason: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    if (error instanceof Error && error.message.includes('awaiting admin approval')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
