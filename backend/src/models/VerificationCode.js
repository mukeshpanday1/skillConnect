import crypto from 'crypto';
import { createModel } from '../store/excelStore.js';
import { hashCode } from '../services/crypto.js';

export const VerificationCode = createModel('VerificationCodes', {
  refs: { user: 'Users' },
  defaults: { target: '', attempts: 0 },
});

const TTL_MS = 15 * 60 * 1000;
const COOLDOWN_MS = 45 * 1000;
const MAX_ATTEMPTS = 5;

// Creates (or replaces) a 6-digit code; returns null when asked again too quickly.
export async function issueCode(userId, purpose, target = '') {
  const existing = await VerificationCode.findOne({ user: userId, purpose });
  if (existing && Date.now() - existing.updatedAt.getTime() < COOLDOWN_MS) return null;
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await VerificationCode.findOneAndUpdate(
    { user: userId, purpose },
    { codeHash: hashCode(code), target, attempts: 0, expiresAt: new Date(Date.now() + TTL_MS) },
    { upsert: true, setDefaultsOnInsert: true }
  );
  return code;
}

// Returns { target } on success, or null when wrong/expired/locked.
export async function consumeCode(userId, purpose, code) {
  const doc = await VerificationCode.findOne({ user: userId, purpose });
  if (!doc) return null;
  if (doc.expiresAt <= new Date()) {
    await doc.deleteOne();
    return null;
  }
  if (doc.attempts >= MAX_ATTEMPTS) {
    await doc.deleteOne();
    return null;
  }
  if (doc.codeHash !== hashCode(String(code || '').trim())) {
    await VerificationCode.updateOne({ _id: doc._id }, { $inc: { attempts: 1 } });
    return null;
  }
  await doc.deleteOne();
  return { target: doc.target };
}
