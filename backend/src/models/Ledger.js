import { createModel } from '../store/excelStore.js';

export const LedgerEntry = createModel('Ledger', {
  refs: { user: 'Users', booking: 'Bookings', payout: 'PayoutRequests' },
  defaults: { availableAt: () => new Date(), held: false, note: '' },
});

export async function balancesFor(userId) {
  const now = new Date();
  const entries = await LedgerEntry.find({ user: String(userId) });
  const balances = new Map();
  for (const entry of entries) {
    const balance = balances.get(entry.currency) || { currency: entry.currency, availableMinor: 0, pendingMinor: 0 };
    if (entry.availableAt <= now && entry.held !== true) balance.availableMinor += entry.amountMinor;
    else balance.pendingMinor += entry.amountMinor;
    balances.set(entry.currency, balance);
  }
  return [...balances.values()];
}

export async function availableFor(userId, currency) {
  const balance = (await balancesFor(userId)).find((item) => item.currency === currency);
  return balance ? balance.availableMinor : 0;
}
