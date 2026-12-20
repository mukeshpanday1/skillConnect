import { createModel } from '../store/excelStore.js';

export const Notification = createModel('Notifications', {
  refs: { user: 'Users' },
  defaults: { type: 'info', body: '', data: {}, readAt: null },
});
