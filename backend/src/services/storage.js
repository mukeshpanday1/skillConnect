import { v2 as cloudinary } from 'cloudinary';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { config } from '../config.js';
import { Media } from '../models/Media.js';

// Public images can use Cloudinary; private and local images are stored on disk.
export async function saveImage(file, ownerId, { isPrivate = false } = {}) {
  if (config.cloudinaryEnabled && !isPrivate) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'skillconnect', resource_type: 'image', transformation: [{ width: 1600, crop: 'limit', quality: 'auto' }] },
        (err, result) => (err ? reject(err) : resolve(result.secure_url))
      );
      stream.end(file.buffer);
    });
  }
  const id = crypto.randomBytes(12).toString('hex');
  await fs.mkdir(config.mediaDir, { recursive: true });
  await fs.writeFile(path.join(config.mediaDir, `${id}.bin`), file.buffer, { flag: 'wx' });
  const doc = await Media.create({ _id: id, contentType: file.mimetype, owner: ownerId, private: isPrivate });
  return isPrivate ? doc._id : `${config.publicUrl}/media/${doc._id}`;
}