import { createModel } from '../store/excelStore.js';

export const Review = createModel('Reviews', {
  refs: { booking: 'Bookings', client: 'Users', provider: 'Users' },
  defaults: { direction: 'client_to_provider', skillName: '', comment: '' },
});
