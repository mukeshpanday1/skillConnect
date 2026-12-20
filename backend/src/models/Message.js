import { createModel } from '../store/excelStore.js';

export const Message = createModel('Messages', {
  refs: { from: 'Users', to: 'Users' },
  defaults: { readAt: null },
});

export const conversationKey = (a, b) => [String(a), String(b)].sort().join('_');
