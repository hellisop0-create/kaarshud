export const VALIDATION_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  fullNameMin: 2,
  fullNameMax: 100,
  emailMax: 180,
  phoneMax: 32,
  locationMax: 160,
  jobTitleMin: 4,
  jobTitleMax: 140,
  jobDescriptionMin: 10,
  jobDescriptionMax: 2000,
  requirementsMax: 1000,
  exactAddressMin: 4,
  exactAddressMax: 240,
  quoteDurationMin: 2,
  quoteDurationMax: 80,
  quoteDescriptionMin: 5,
  quoteDescriptionMax: 1500,
  chatMessageMax: 2000,
  reviewCommentMax: 1200,
  bioMax: 1500,
  maxJobPhotos: 6,
  maxSkills: 25,
} as const;

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= VALIDATION_LIMITS.emailMax;
}

export function isValidSafeId(id: string): boolean {
  return id.length >= 1 && id.length <= VALIDATION_LIMITS.idMaxLength && VALIDATION_LIMITS.idPattern.test(id);
}

export function isValidFrenchPostalCode(postcode: string): boolean {
  return /^\d{5}$/.test(postcode.trim());
}

export function isValidFrenchPhoneNumber(phone: string): boolean {
  const normalized = phone.trim().replace(/[\s().-]/g, '');
  const international = normalized.startsWith('0')
    ? `+33${normalized.slice(1)}`
    : normalized.replace(/^0033/, '+33');
  if (!/^\+33[1-7]\d{8}$/.test(international)) return false;

  // Reject obvious placeholder numbers such as +33 6 00 00 00 00.
  const nationalDigits = international.slice(3);
  if (/^(\d)\1+$/.test(nationalDigits)) return false;
  if (/^0{8,}$/.test(nationalDigits.slice(1))) return false;

  return true;
}

export function toEuroCents(amount: number): number {
  return Math.max(0, Math.round(Number(amount) * 100));
}

export function fromEuroCents(cents: number): number {
  return Math.round(Number(cents)) / 100;
}

export function computeProfileCompletion(input: {
  fullName?: string;
  photoUrl?: string;
  bio?: string;
  skills?: string[];
  serviceAreas?: string[];
  qualifications?: string[];
  certificates?: string[];
  insuranceDocUrl?: string;
}): number {
  let score = 25; // Base registration
  if (input.photoUrl) score += 15;
  if (input.bio && input.bio.trim().length >= 20) score += 15;
  if (input.skills && input.skills.length > 0) score += 10;
  if (input.serviceAreas && input.serviceAreas.length > 0) score += 10;
  if (input.qualifications && input.qualifications.length > 0) score += 10;
  if (input.certificates && input.certificates.length > 0) score += 10;
  if (input.insuranceDocUrl) score += 5;
  return Math.min(100, score);
}
