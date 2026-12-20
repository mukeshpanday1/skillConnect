import { createModel } from '../store/excelStore.js';

export const COMPLAINT_CATEGORIES = ['no_show', 'poor_quality', 'overcharge', 'safety', 'fraud', 'abusive', 'payment_issue', 'other'];

export const Complaint = createModel('Complaints', {
  refs: { booking: 'Bookings', raisedBy: 'Users', against: 'Users' },
  defaults: { status: 'open', messages: [] },
});
