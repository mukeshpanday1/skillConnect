import { createModel } from '../store/excelStore.js';

export const User = createModel('Users', {
  refs: { 'kyc.frontMedia': 'Media', 'kyc.selfieMedia': 'Media' },
  hidden: ['password', 'pushToken'],
  defaults: {
    phone: '',
    avatar: '',
    bio: '',
    city: '',
    country: '',
    skills: [],
    status: 'available',
    statusNote: '',
    ratingSum: 0,
    ratingCount: 0,
    ratingAvg: 0,
    ratingScore: 3.5,
    completedJobs: 0,
    clientRatingSum: 0,
    clientRatingCount: 0,
    clientRatingAvg: 0,
    role: 'user',
    emailVerified: false,
    phoneVerified: false,
    kyc: { status: 'none', legalName: '', idType: '', idLast4: '', idNumberEnc: '', rejectReason: '' },
    payoutMethod: { holderName: '', label: '', enc: '' },
    pushToken: '',
    isActive: true,
  },
});

export function publicUser(u) {
  if (!u) return null;
  const o = u.toObject ? u.toObject() : u;
  return {
    id: String(o._id),
    name: o.name,
    avatar: o.avatar,
    bio: o.bio,
    city: o.city,
    country: o.country,
    skills: o.skills,
    status: o.status,
    statusNote: o.statusNote,
    ratingAvg: o.ratingAvg,
    ratingCount: o.ratingCount,
    ratingScore: o.ratingScore,
    completedJobs: o.completedJobs,
    clientRatingAvg: o.clientRatingAvg,
    clientRatingCount: o.clientRatingCount,
    emailVerified: o.emailVerified,
    phoneVerified: o.phoneVerified,
    kycVerified: o.kyc?.status === 'verified',
    createdAt: o.createdAt,
    coords: o.location?.coordinates ? { lng: o.location.coordinates[0], lat: o.location.coordinates[1] } : null,
  };
}

export function privateUser(u) {
  const o = u.toObject ? u.toObject() : u;
  return {
    ...publicUser(o),
    email: o.email,
    phone: o.phone,
    role: o.role,
    kyc: { status: o.kyc?.status || 'none', legalName: o.kyc?.legalName || '', rejectReason: o.kyc?.rejectReason || '' },
    payoutMethod: o.payoutMethod?.kind ? { kind: o.payoutMethod.kind, holderName: o.payoutMethod.holderName, label: o.payoutMethod.label } : null,
  };
}
