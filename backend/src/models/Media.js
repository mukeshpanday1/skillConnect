import { createModel } from '../store/excelStore.js';

export const Media = createModel('Media', {
  refs: { owner: 'Users' },
  defaults: { private: false },
});
