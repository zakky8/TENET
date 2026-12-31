// Reads one public web page. _shared/tools.md says which hosts are allowed.

import { readPage } from '../engine/net.ts';
import type { Tool } from '../engine/gate.ts';

export const pages: Tool[] = [{
  name: 'page.read', about: 'reads one public web page', reads: true, args: { host: 'text', path: 'text' },
  async run({ host, path }) {
    if (!String(path).startsWith('/')) throw new Error('the path starts with a slash');
    const page = await readPage(`https://${host}${path}`, [String(host)]);
    return `${page.address} says:\n\n${page.text.slice(0, 6000)}`;
  },
}];
