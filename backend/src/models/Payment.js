import { createModel } from '../store/excelStore.js';

export const Payment = createModel('Payments', {
  refs: { booking: 'Bookings', client: 'Users' },
  defaults: { status: 'created', refundedMinor: 0 },
});
