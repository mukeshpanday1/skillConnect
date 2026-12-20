import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test, { after } from 'node:test';

const workbookFile = path.join(os.tmpdir(), `skillconnect-store-test-${process.pid}.xlsx`);
const mediaDirectory = path.join(os.tmpdir(), `skillconnect-media-test-${process.pid}`);
process.env.EXCEL_FILE = workbookFile;
process.env.MEDIA_DIR = mediaDirectory;

const { initializeExcelStore } = await import('./excelStore.js');
const { User } = await import('../models/User.js');
const { Post } = await import('../models/Post.js');
const { Media } = await import('../models/Media.js');
const { Complaint } = await import('../models/Complaint.js');
const { saveImage } = await import('../services/storage.js');
const { strFromU8, unzipSync } = await import('fflate');

after(async () => {
  await fs.rm(workbookFile, { force: true });
  await fs.rm(`${workbookFile}.tmp`, { force: true });
  await fs.rm(mediaDirectory, { recursive: true, force: true });
});

test('persists records, preserves hidden user fields, filters and populates workbook data', async () => {
  await initializeExcelStore();

  const author = await User.create({
    name: 'Excel Provider',
    email: 'excel-provider@example.com',
    password: 'stored-hash',
    pushToken: 'push-token',
    skills: [{ name: 'Carpenter', category: 'Home Services' }],
  });
  const second = await User.create({
    name: 'Second Provider',
    email: 'second-provider@example.com',
    password: 'another-hash',
    skills: [{ name: 'Driver' }],
  });

  const publicUser = await User.findById(author._id);
  assert.equal(publicUser.password, undefined);
  publicUser.bio = 'Profile updated';
  await publicUser.save();
  const privateUser = await User.findById(author._id).select('+password +pushToken');
  assert.equal(privateUser.password, 'stored-hash');
  assert.equal(privateUser.pushToken, 'push-token');
  assert.ok(privateUser.createdAt instanceof Date);

  const providers = await User.find({ 'skills.name': /carpenter/i }).sort({ name: 1 }).skip(0).limit(10);
  assert.deepEqual(providers.map((user) => user._id), [author._id]);

  const post = await Post.create({ author: author._id, caption: 'Portfolio' });
  const populatedPost = await Post.findById(post._id).populate('author', 'name');
  assert.equal(populatedPost.author.name, 'Excel Provider');
  await Post.findOneAndUpdate(
    { _id: post._id, likes: { $ne: second._id } },
    { $addToSet: { likes: second._id }, $inc: { likeCount: 1 } },
    { new: true }
  );
  assert.equal((await Post.findById(post._id)).likeCount, 1);

  const complaint = await Complaint.create({
    type: 'report',
    raisedBy: author._id,
    against: second._id,
    category: 'other',
    description: 'A report for persistence testing',
  });
  const populatedComplaint = await Complaint.findById(complaint._id).populate('raisedBy against', 'name');
  populatedComplaint.messages.push({ from: author._id, text: 'Reply' });
  await populatedComplaint.save();
  assert.equal(populatedComplaint.raisedBy.name, 'Excel Provider');
  assert.equal((await Complaint.findById(complaint._id)).raisedBy, author._id);

  const image = Buffer.from('test image data');
  const mediaUrl = await saveImage({ buffer: image, mimetype: 'image/png' }, author._id);
  const mediaId = mediaUrl.split('/').at(-1);
  assert.equal((await Media.findById(mediaId)).contentType, 'image/png');
  assert.deepEqual(await fs.readFile(path.join(mediaDirectory, `${mediaId}.bin`)), image);

  const files = unzipSync(new Uint8Array(await fs.readFile(workbookFile)));
  assert.equal((strFromU8(files['xl/worksheets/sheet1.xml']).match(/<row /g) || []).length, 3);
  assert.ok(strFromU8(files['xl/workbook.xml']).includes('name="Users"'));
  const reopened = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { initializeExcelStore } from './src/store/excelStore.js';
    import { User } from './src/models/User.js';
    await initializeExcelStore();
    await User.updateOne({ email: 'excel-provider@example.com' }, { bio: 'Updated by a single-model process' });
    const user = await User.findOne({ email: 'excel-provider@example.com' }).select('+password +pushToken');
    console.log(JSON.stringify({ name: user.name, bio: user.bio, password: user.password, pushToken: user.pushToken, hasDate: user.createdAt instanceof Date }));
  `], { encoding: 'utf8', env: { ...process.env, EXCEL_FILE: workbookFile } });
  assert.equal(reopened.status, 0, reopened.stderr);
  assert.deepEqual(JSON.parse(reopened.stdout), {
    name: 'Excel Provider',
    bio: 'Updated by a single-model process',
    password: 'stored-hash',
    pushToken: 'push-token',
    hasDate: true,
  });
  const updatedFiles = unzipSync(new Uint8Array(await fs.readFile(workbookFile)));
  const sheets = strFromU8(updatedFiles['xl/workbook.xml']);
  assert.ok(sheets.includes('name="Posts"'));
  assert.ok(sheets.includes('name="Media"'));
  assert.ok(sheets.includes('name="Complaints"'));
});
