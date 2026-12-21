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
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import { JobRequest, JobStatus, ProfessionalProfile } from '../../types/marketplace';
import { approximateCoordinates, calculateDistanceKm, encodeGeohash } from '../../utils/geohash';
import { sanitizeText, VALIDATION_LIMITS } from '../../utils/validation';
import { createNotification } from '../notifications/notificationService';

export interface MatchedJobResult {
  job: JobRequest;
  distanceKm: number;
}

function toMillis(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  if (typeof value === 'string' || typeof value === 'number') return new Date(value).getTime();
  return 0;
}

export async function createJobRequest(params: {
  customerId: string;
  customerName: string;
  customerPhoto?: string;
  title: string;
  categoryId: string;
  categoryName: string;
  description: string;
  requirements?: string;
  photos: string[];
  approximateLocation: string;
  country?: string;
  exactAddress: string;
  postcode: string;
  lat: number;
  lng: number;
  preferredDate?: string;
  matchingRadiusKm: number;
}): Promise<string> {
  const jobsPath = 'jobs';
  try {
    const jobRef = doc(collection(db, jobsPath));
    const approx = approximateCoordinates(params.lat, params.lng);
    const geohash = encodeGeohash(approx.lat, approx.lng);
    const radius = Math.min(5, Math.max(1, params.matchingRadiusKm || 3));

    // Discover matching approved professionals within configured radius (3-5 km)
    let matchedIds: string[] = [];
    try {
      const prosSnap = await getDocs(
        query(
          collection(db, 'professionals'),
          where('status', '==', 'approved'),
          where('categoryId', '==', params.categoryId),
          limit(50)
        )
      );
      matchedIds = prosSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ProfessionalProfile, 'id'>) }))
        .filter((p) => {
          if (!p.available) return false;
          const dist = calculateDistanceKm(approx.lat, approx.lng, p.lat, p.lng);
          return dist <= radius;
        })
        .slice(0, 50)
        .map((p) => p.userId);
    } catch {
      matchedIds = [];
    }

    await setDoc(jobRef, {
      customerId: params.customerId,
      customerName: sanitizeText(params.customerName, VALIDATION_LIMITS.fullNameMax),
      customerPhoto: sanitizeText(params.customerPhoto || '', 1000),
      title: sanitizeText(params.title, VALIDATION_LIMITS.jobTitleMax),
      categoryId: params.categoryId,
      categoryName: sanitizeText(params.categoryName, 80),
      description: sanitizeText(params.description, VALIDATION_LIMITS.jobDescriptionMax),
      requirements: sanitizeText(params.requirements || '', VALIDATION_LIMITS.requirementsMax),
      photos: params.photos.slice(0, VALIDATION_LIMITS.maxJobPhotos),
      approximateLocation: sanitizeText(params.approximateLocation, 120),
      country: sanitizeText(params.country || 'France', 80),
      postcode: sanitizeText(params.postcode, 20),
      lat: approx.lat,
      lng: approx.lng,
      geohash,
      preferredDate: sanitizeText(params.preferredDate || '', 40),
      matchingRadiusKm: radius,
      matchedProfessionalIds: matchedIds,
      status: 'open' as JobStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Store exact street address isolated in private subcollection until booking stage
    await setDoc(doc(db, 'jobs', jobRef.id, 'private', 'address'), {
      customerId: params.customerId,
      exactAddress: sanitizeText(params.exactAddress, VALIDATION_LIMITS.exactAddressMax),
      accessNotes: '',
      createdAt: serverTimestamp(),
    });

    await Promise.all(
      matchedIds.map((professionalId) =>
        createNotification({
          userId: professionalId,
          type: 'new_matching_job',
          title: 'New job nearby — don’t miss it!',
          body: `${params.title.trim()} was posted in ${params.approximateLocation}. Open it now and send a quote before another pro does.`,
          link: '/professional/jobs',
        })
      )
    );

    return jobRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, jobsPath);
  }
}

export async function getJobExactAddress(jobId: string): Promise<string> {
  const path = `jobs/${jobId}/private/address`;
  try {
    const snap = await getDoc(doc(db, 'jobs', jobId, 'private', 'address'));
    if (!snap.exists()) return '';
    return (snap.data()?.exactAddress as string) || '';
  } catch {
    return '';
  }
}

export async function listCustomerJobs(customerId: string): Promise<JobRequest[]> {
  const path = 'jobs';
  try {
    const q = query(
      collection(db, path),
      where('customerId', '==', customerId),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<JobRequest, 'id'>),
      }))
      .filter((job) => job.status !== 'cancelled')
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listNearbyMatchingJobs(
  professional: ProfessionalProfile,
  maxRadiusKm = 5
): Promise<MatchedJobResult[]> {
  const path = 'jobs';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['open', 'quoted']),
      limit(40)
    );
    const snap = await getDocs(q);
    const effectiveMax = Math.min(5, Math.max(1, maxRadiusKm));

    const normalizeCategory = (value: string | undefined) =>
      (value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const professionalCategoryId = normalizeCategory(professional.categoryId);
    const professionalCategoryName = normalizeCategory(professional.categoryName);

    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<JobRequest, 'id'>),
      }))
      .filter((job) => job.customerId !== professional.userId)
      .map((job) => {
        const distanceKm = calculateDistanceKm(
          professional.lat,
          professional.lng,
          job.lat,
          job.lng
        );
        return { job, distanceKm };
      })
      .filter(({ job, distanceKm }) => {
        const allowedRadius = Math.min(effectiveMax, job.matchingRadiusKm || 3);
        const categoryMatch =
          normalizeCategory(job.categoryId) === professionalCategoryId ||
          normalizeCategory(job.categoryName) === professionalCategoryName ||
          normalizeCategory(job.categoryId) === professionalCategoryName ||
          normalizeCategory(job.categoryName) === professionalCategoryId;
        // Use the same live jobs as Landing, filtered only by worker category.
        return categoryMatch;
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listPublicOpenJobs(limitCount = 30): Promise<JobRequest[]> {
  const path = 'jobs';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['open', 'quoted']),
      limit(limitCount)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<JobRequest, 'id'>),
      }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateJobStatus(jobId: string, status: JobStatus): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    await updateDoc(doc(db, 'jobs', jobId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
