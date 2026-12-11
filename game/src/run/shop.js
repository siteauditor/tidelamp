// The floating market: five cards (two common, two uncommon, one rare), two keepsakes and a card removal whose
// price rises each time the keeper uses it. Stock and prices are rolled once, on arrival, from the 'rewards'
// stream; the Haggler's Knot takes a share off every price.

import { randomInt } from '../core/seededRandom.js';
import { draftableCards } from '../data/cardLibrary.js';
import { getKeepsakeDef } from '../data/keepsakes.js';
import { rollKeepsakes } from './rewards.js';

const CARD_PRICES = { common: [45, 55], uncommon: [68, 82], rare: [135, 160] };
const KEEPSAKE_PRICES = { common: [135, 150], uncommon: [175, 195], rare: [235, 260] };
const SHELF = ['common', 'common', 'uncommon', 'uncommon', 'rare'];
export const REMOVAL_BASE = 75;
export const REMOVAL_STEP = 25;

/** The share the keeper's keepsakes take off market prices. */
export function shopDiscount(run) {
  return run.keepsakes.reduce((sum, id) => sum + (getKeepsakeDef(id).run?.shopDiscount ?? 0), 0);
}

function price(rng, [low, high], discount) {
  return Math.round((low + randomInt(rng, 'rewards', high - low + 1)) * (1 - discount));
}

/** Stock a market for the run as it stands: cards by shelf rarity, no repeats, keepsakes it does not own. */
export function stockShop(run) {
  const discount = shopDiscount(run);
  const pool = draftableCards();
  const cards = [];
  for (const rarity of SHELF) {
    const options = pool.filter((card) => card.rarity === rarity && !cards.some((entry) => entry.id === card.id));
    const card = options[randomInt(run.rng, 'rewards', options.length)];
    cards.push({ id: card.id, price: price(run.rng, CARD_PRICES[rarity], discount), sold: false });
  }
  const keepsakes = rollKeepsakes(run.rng, run.keepsakes, 2).map((id) => ({
    id, price: price(run.rng, KEEPSAKE_PRICES[getKeepsakeDef(id).rarity], discount), sold: false,
  }));
  return { cards, keepsakes, removePrice: removalPrice(run), removed: false };
}

/** What cutting one card from the deck costs now. */
export function removalPrice(run) {
  return Math.round((REMOVAL_BASE + REMOVAL_STEP * run.removals) * (1 - shopDiscount(run)));
}

/** Why a market item cannot be bought, or null. `kind` is card, keepsake or removal. */
export function purchaseBlocker(run, kind, index = 0) {
  const shop = run.shop;
  if (!shop) return 'No market here';
  const item = kind === 'card' ? shop.cards[index] : kind === 'keepsake' ? shop.keepsakes[index] : null;
  if (kind !== 'removal' && !item) return 'Nothing there';
  if (item?.sold || (kind === 'removal' && shop.removed)) return 'Sold';
  const cost = kind === 'removal' ? shop.removePrice : item.price;
  if (run.pearls < cost) return 'Not enough pearls';
  if (kind === 'removal' && run.deck.length <= 5) return 'Your deck is too thin';
  return null;
}
