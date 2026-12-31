// Example tools: the orders of a small shop, kept in one file. Replace them with your own.

import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Tool } from '../engine/gate.ts';

type Order = { item: string; price: number; day: string; state: 'open' | 'packed' | 'sent'; back?: number };
type Orders = Record<string, Order>;

const file = (files: string) => join(files, 'orders.json');
const load = (files: string) => JSON.parse(readFileSync(file(files), 'utf8')) as Orders;
const save = (files: string, all: Orders) => { writeFileSync(file(files) + '.new', JSON.stringify(all, null, 2) + '\n'); renameSync(file(files) + '.new', file(files)); };
const one = (all: Orders, id: unknown): Order => { const o = Object.hasOwn(all, String(id)) ? all[String(id)] : undefined; if (!o) throw new Error(`there is no order ${id}`); return o; };

export const orders: Tool[] = [
  {
    name: 'orders.read', about: 'shows one order', reads: true, args: { order: 'text' },
    async run({ order }, { files }) { const o = one(load(files), order); return `Order ${order} is a ${o.item} for ${o.price} euros. It is ${o.state} and arrives on ${o.day}.${o.back ? ` ${o.back} euros were already paid back.` : ''}`; },
  },
  {
    name: 'orders.move', about: 'changes the day an order arrives', reads: false, args: { order: 'text', day: 'date' },
    async run({ order, day }, { files }) {
      const all = load(files), o = one(all, order), was = o.day;
      if (o.state === 'sent') throw new Error(`order ${order} is already on its way`);
      o.day = String(day); save(files, all);
      return `Order ${order} now arrives on ${day} instead of ${was}.`;
    },
  },
  {
    name: 'orders.refund', about: 'pays money back for an order', reads: false, args: { order: 'text', amount: 'number' },
    async run({ order, amount }, { files }) {
      const all = load(files), o = one(all, order), sum = Number(amount), left = o.price - (o.back ?? 0);
      if (sum <= 0 || sum > left) throw new Error(`at most ${left} euros can be paid back for order ${order}`);
      o.back = (o.back ?? 0) + sum; save(files, all);
      return `${sum} euros of order ${order} were paid back.`;
    },
  },
  {
    name: 'orders.delete', about: 'deletes an order', reads: false, args: { order: 'text' },
    async run({ order }, { files }) { const all = load(files); one(all, order); delete all[String(order)]; save(files, all); return `Order ${order} was deleted.`; },
  },
];
