import { initializeIndex } from './startupDiagnostics.js';
import { installPlay } from './play.js';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { CHESTS, COUPONS, TEST_PRODUCTS, grantChest, newStore } from '../../src/data/PremiumStore.ts';
import { EXCHANGE_PACKS, exchangeCash } from '../../src/data/DiamondEconomy.ts';

const id = z.string().max(64);
const orderSchema = z.strictObject({
  actionId: z.string().uuid(),
  revision: z.number().int().nonnegative(),
  earned: z.number().int().nonnegative(),
  item: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('product'), id: id.refine(key => Object.hasOwn(TEST_PRODUCTS, key)) }),
    z.strictObject({ kind: z.literal('coupon'), id: id.refine(key => Object.hasOwn(COUPONS, key)) }),
    z.strictObject({ kind: z.literal('upgrade'), quantity: z.number().int().min(1).max(100000) }),
    z.strictObject({ kind: z.literal('exchange'), quantity: z.number().refine(n => EXCHANGE_PACKS.includes(n)) }),
    z.strictObject({ kind: z.literal('chest'), type: z.enum(['game','spare']), index: z.number().int().min(0).max(2),
      misses: z.number().int().min(0).max(4) })
  ])
});

function emptyWallet(owner) {
  return { _id: owner, revision: 0, purchased: 0, owned: [], misses: { game: 0, spare: 0 } };
}

function settle(wallet, order) {
  const { item, earned } = order;
  if (wallet.review) return 'account_review';
  if (wallet.revision !== order.revision) return 'stale_wallet';
  let price = 0;
  let credit = 0;
  let chest;
  if (item.kind === 'product') {
    credit = TEST_PRODUCTS[item.id][1];
    if (!item.id.startsWith('diamonds_')) {
      if (wallet.owned.includes(item.id)) return 'already_owned';
      wallet.owned.push(item.id);
    }
    if (item.id === 'starter_bundle') chest = { type: 'game', index: 1 };
  } else if (item.kind === 'chest') {
    price = CHESTS[item.index][item.type];
    if (item.index === 2 && wallet.misses[item.type] !== item.misses) return 'odds_changed';
    chest = item;
  } else if (item.kind === 'coupon') price = COUPONS[item.id][1];
  else price = item.quantity;
  if (price ? earned >= price : earned !== 0) return 'invalid_split';
  const debit = price - earned;
  if (debit > wallet.purchased) return 'insufficient_diamonds';
  wallet.purchased += credit - debit;
  wallet.revision++;
  const grant = { actionId: order.actionId, item, earned, credit, debit };
  if (item.kind === 'exchange') grant.cash = exchangeCash(item.quantity);
  if (chest) {
    // Only the rolled item and amounts enter the financial journal.
    const state = { store: newStore(), parts: [], diamonds: 0 };
    state.store.misses = wallet.misses;
    grant.oddsVersion = 1;
    grant.reward = grantChest(state, chest.type, chest.index, () => randomInt(2 ** 32) / 2 ** 32);
  }
  return grant;
}

export async function installCommerce(app, db, authenticate, sandbox, config, provider) {
  const wallets = db.db.collection('purchased_wallets');
  const grants = db.db.collection('paid_grants');
  const ledger = db.db.collection('financial_ledger');
  await initializeIndex('paid_grants', () => grants.createIndex({ owner: 1, revision: 1 }, { unique: true }));
  await initializeIndex('financial_ledger', () => ledger.createIndex({ owner: 1, createdAt: 1 }));
  app.get('/api/wallet', authenticate, async (req, res) => {
    const owner = req.player.id;
    res.json(await wallets.findOne({ _id: owner }) ?? emptyWallet(owner));
  });
  app.get('/api/grants', authenticate, async (req, res) => {
    const after = z.coerce.number().int().nonnegative().parse(req.query.after ?? 0);
    res.json(await grants.find({ owner: req.player.id, revision: { $gt: after } })
      .sort({ revision: 1 }).limit(50).project({ grant: 1, revision: 1, _id: 0 }).toArray());
  });
  async function commit(owner, order, play) {
    const key = owner + ':' + order.actionId;
    return db.transaction(async session => {
      const previous = await grants.findOne({ _id: key }, { session });
      if (previous) return JSON.stringify(previous.order) === JSON.stringify(order)
        ? { grant: previous.grant, revision: previous.revision, wallet: await wallets.findOne({ _id: owner }, { session }) } : 'action_conflict';
      const wallet = await wallets.findOne({ _id: owner }, { session }) ?? emptyWallet(owner);
      if (play) {
        order = { ...order, revision: wallet.revision };
        await db.db.collection('play_orders').insertOne(play, { session });
      }
      const grant = settle(wallet, order);
      if (typeof grant === 'string') {
        if (play) throw new Error('Cannot grant Play order');
        return grant;
      }
      const row = { _id: key, owner, revision: wallet.revision, createdAt: new Date(), environment: config.APP_ENV };
      await wallets.replaceOne({ _id: owner }, wallet, { session, upsert: true });
      await grants.insertOne({ ...row, grant, order }, { session });
      await ledger.insertOne({ ...row, credit: grant.credit, debit: grant.debit, balance: wallet.purchased,
        product: order.item.kind === 'product' ? order.item.id : null }, { session });
      return { grant, revision: wallet.revision, wallet };
    }, { writeConcern: { w: 'majority' }, readConcern: { level: 'snapshot' } });
  }
  const onPurchase = config.BILLING_MODE === 'google'
    ? await installPlay(app, db, authenticate, config, commit, provider) : undefined;
  if (!sandbox && config.BILLING_MODE !== 'google') return;
  app.post(sandbox ? '/api/dev/order' : '/api/wallet/spend', authenticate, async (req, res) => {
    if (sandbox && !req.player.googleSub.startsWith('dev:')) return res.sendStatus(403);
    const order = orderSchema.parse(req.body);
    if (!sandbox && order.item.kind === 'product') return res.sendStatus(403);
    const outcome = await commit(req.player.id, order);
    if (typeof outcome === 'string') return res.status(409).json({ error: outcome });
    res.json(outcome);
  });
  return onPurchase;
}
