// All tools of this project. A tool works only when it is in this list and in the table of _shared/tools.md.

import type { Tool } from '../engine/gate.ts';
import { orders } from './orders.ts';
import { pages } from './pages.ts';

export const tools: Tool[] = [...orders, ...pages];
