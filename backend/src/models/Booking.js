import { createModel } from '../store/excelStore.js';
import { BOOKING_STATUS } from '../constants.js';

export const Booking = createModel('Bookings', {
  refs: { client: 'Users', provider: 'Users', payment: 'Payments' },
  defaults: {
    quantity: 1,
    platformFeeMinor: 0,
    providerEarningMinor: 0,
    scheduledFor: () => new Date(),
    notes: '',
    address: '',
    status: BOOKING_STATUS.PENDING_PAYMENT,
    startOtp: '',
    endOtp: '',
    otpAttempts: 0,
    cancelReason: '',
    reviewed: false,
    clientReviewed: false,
    disputeOpen: false,
  },
});

const CONTACT_VISIBLE = [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS];

// Shapes a booking for one viewer: only the client sees OTPs, phones are visible only while a job is active.
export function serializeBooking(b, viewerId) {
  const o = b.toObject ? b.toObject() : b;
  const id = String(viewerId);
  const clientId = String(o.client?._id || o.client);
  const isClient = clientId === id;
  const showPhone = CONTACT_VISIBLE.includes(o.status);

  const shapeUser = (u, withPhone) => {
    if (!u || !u._id) return u ? { id: String(u) } : null;
    return {
      id: String(u._id),
      name: u.name,
      avatar: u.avatar,
      city: u.city,
      ratingAvg: u.ratingAvg,
      ratingCount: u.ratingCount,
      clientRatingAvg: u.clientRatingAvg,
      clientRatingCount: u.clientRatingCount,
      phone: withPhone ? u.phone : undefined,
    };
  };

  const out = {
    id: String(o._id),
    role: isClient ? 'client' : 'provider',
    client: shapeUser(o.client, showPhone && !isClient),
    provider: shapeUser(o.provider, showPhone && isClient),
    skill: o.skill,
    plan: o.plan,
    quantity: o.quantity,
    currency: o.currency,
    unitPriceMinor: o.unitPriceMinor,
    amountMinor: o.amountMinor,
    platformFeeMinor: o.platformFeeMinor,
    providerEarningMinor: o.providerEarningMinor,
    scheduledFor: o.scheduledFor,
    notes: o.notes,
    address: o.address,
    coords: o.location?.coordinates ? { lng: o.location.coordinates[0], lat: o.location.coordinates[1] } : null,
    status: o.status,
    startedAt: o.startedAt,
    endedAt: o.endedAt,
    cancelledAt: o.cancelledAt,
    cancelReason: o.cancelReason,
    reviewed: o.reviewed,
    clientReviewed: o.clientReviewed,
    disputeOpen: o.disputeOpen,
    createdAt: o.createdAt,
  };
  if (isClient && showPhone && o.providerLocation?.coordinates) {
    out.providerLocation = {
      lat: o.providerLocation.coordinates[1],
      lng: o.providerLocation.coordinates[0],
      updatedAt: o.providerLocationAt,
    };
  }
  if (isClient) {
    if (o.status === BOOKING_STATUS.CONFIRMED) out.startOtp = o.startOtp;
    if (o.status === BOOKING_STATUS.IN_PROGRESS) out.endOtp = o.endOtp;
  }
  return out;
}
