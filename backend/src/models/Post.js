import { createModel } from '../store/excelStore.js';

export const Post = createModel('Posts', {
  refs: { author: 'Users' },
  defaults: { images: [], caption: '', skillTag: '', likes: [], likeCount: 0 },
});
