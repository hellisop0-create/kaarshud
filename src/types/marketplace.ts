export type UserRole = 'customer' | 'professional' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type ProfessionalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type JobStatus = 'open' | 'quoted' | 'booked' | 'completed' | 'cancelled';
export type QuoteStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn';
export type BookingStatus = 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'provider_not_configured' | 'pending_completion' | 'settled';
export type PromotionStatus = 'pending' | 'approved' | 'rejected';

export interface FirestoreTimestampLike {
  toDate: () => Date;
  seconds: number;
  nanoseconds: number;
}

export interface UserAccount {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  photoUrl?: string;
  location?: string;
  country?: string;
  postcode?: string;
  role: UserRole;
  accountStatus: AccountStatus;
  fcmTokens?: string[];
  createdAt?: FirestoreTimestampLike | Date | null;
  updatedAt?: FirestoreTimestampLike | Date | null;
}

export interface ProfessionalProfile {
  id: string;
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
  postcode?: string;
  lat: number;
  lng: number;
  geohash: string;
  serviceAreas: string[];
  qualifications: string[];
  certificates: string[];
  insuranceDocUrl?: string;
  status: ProfessionalStatus;
  rejectionReason?: string;
  level: number;
  completedJobs: number;
  satisfiedClients: number;
  averageRating: number;
  reviewCount: number;
  profileCompletion: number;
  available: boolean;
  createdAt?: FirestoreTimestampLike | Date | null;
  updatedAt?: FirestoreTimestampLike | Date | null;
}

export interface JobRequest {
  id: string;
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
  postcode: string;
  lat: number;
  lng: number;
  geohash: string;
  preferredDate?: string;
  matchingRadiusKm: number;
  matchedProfessionalIds: string[];
  status: JobStatus;
  createdAt?: FirestoreTimestampLike | Date | null;
  updatedAt?: FirestoreTimestampLike | Date | null;
}

export interface JobPrivateAddress {
  customerId: string;
  exactAddress: string;
  accessNotes?: string;
  createdAt?: FirestoreTimestampLike | Date | null;
}

export interface Quote {
  id: string;
  jobId: string;
  jobTitle: string;
  customerId: string;
  professionalId: string;
  professionalName: string;
  professionalPhoto?: string;
  professionalLevel: number;
  professionalRating: number;
  price: number;
  priceCents?: number;
  currency?: 'EUR';
  estimatedDuration: string;
  description: string;
  status: QuoteStatus;
  createdAt?: FirestoreTimestampLike | Date | null;
  updatedAt?: FirestoreTimestampLike | Date | null;
}

export interface Booking {
  id: string;
  jobId: string;
  quoteId: string;
  customerId: string;
  customerName: string;
  professionalId: string;
  professionalName: string;
  title: string;
  categoryName: string;
  exactAddress?: string;
  appointmentDate: string;
  agreedPrice: number;
  agreedPriceCents?: number;
  currency?: 'EUR';
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  reviewed: boolean;
  createdAt?: FirestoreTimestampLike | Date | null;
  updatedAt?: FirestoreTimestampLike | Date | null;
}

export interface Review {
  id: string;
  bookingId: string;
  jobId: string;
  customerId: string;
  customerName: string;
  professionalId: string;
  rating: number;
  comment?: string;
  status: 'approved' | 'flagged';
  createdAt?: FirestoreTimestampLike | Date | null;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  customerId: string;
  customerName: string;
  customerPhoto?: string;
  professionalId: string;
  professionalName: string;
  professionalPhoto?: string;
  jobId?: string;
  jobTitle?: string;
  status?: 'active' | 'closed';
  lastMessage: string;
  lastMessageAt?: FirestoreTimestampLike | Date | null;
  unreadBy?: Record<string, number>;
  presence?: Record<string, FirestoreTimestampLike | Date | null>;
  createdAt?: FirestoreTimestampLike | Date | null;
  updatedAt?: FirestoreTimestampLike | Date | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  jobId?: string;
  senderId: string;
  senderName: string;
  text?: string;
  imageUrl?: string;
  type?: 'text' | 'offer' | 'hire_request' | 'system';
  offerAmount?: number;
  offerCurrency?: 'EUR';
  offerStatus?: 'pending' | 'accepted' | 'rejected';
  offerCustomerName?: string;
  offerProfessionalName?: string;
  hireDetails?: string;
  hireDateTime?: string;
  paymentStatus?: 'coming_soon' | 'unpaid' | 'paid';
  respondedAt?: FirestoreTimestampLike | Date | null;
  readBy: string[];
  seenBy?: string[];
  createdAt?: FirestoreTimestampLike | Date | null;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt?: FirestoreTimestampLike | Date | null;
}

export interface WorkCompletionReport {
  id: string;
  conversationId: string;
  jobId?: string;
  requestId: string;
  customerId: string;
  customerName: string;
  professionalId: string;
  professionalName: string;
  workDetails: string;
  amount: number;
  rating?: number;
  scheduledTime: string;
  status: 'reported_completed';
  createdAt?: FirestoreTimestampLike | Date | null;
}

export interface LevelUpgradeRequest {
  id: string;
  professionalId: string;
  professionalName: string;
  professionalPhoto?: string;
  currentLevel: number;
  requestedLevel: number;
  satisfiedClients: number;
  completedJobs: number;
  averageRating: number;
  status: PromotionStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  createdAt?: FirestoreTimestampLike | Date | null;
  updatedAt?: FirestoreTimestampLike | Date | null;
}

export interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  iconName?: string;
  active: boolean;
  popular: boolean;
  displayOrder: number;
  updatedAt?: FirestoreTimestampLike | Date | null;
}

export interface LevelThresholds {
  level1: number;
  level2: number;
  level3: number;
  level4: number;
}

export interface PlatformSettings {
  id: string;
  defaultMatchingRadiusKm: number;
  maxMatchingRadiusKm: number;
  levelThresholds: LevelThresholds;
  supportedAreas: string[];
  paymentProviderConfigured: boolean;
  updatedAt?: FirestoreTimestampLike | Date | null;
  updatedBy?: string;
}

export interface AdminLog {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt?: FirestoreTimestampLike | Date | null;
}
