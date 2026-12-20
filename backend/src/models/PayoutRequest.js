import { createModel } from '../store/excelStore.js';

export const PayoutRequest = createModel('PayoutRequests', {
  refs: { user: 'Users', processedBy: 'Users' },
  defaults: { status: 'requested', txnRef: '', adminNote: '' },
});
