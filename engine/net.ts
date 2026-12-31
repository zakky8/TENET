// Reads one public web page. Only https, only hosts from a list, and never an address inside a private network,
// also when a public name points there or a redirect leads there.

import { lookup } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import type { LookupFunction } from 'node:net';

const inside = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) inside.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 127], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) inside.addSubnet(net, bits, 'ipv6');

export const isInside = (address: string) => { const v = isIP(address); return v === 0 || inside.check(address, v === 6 ? 'ipv6' : 'ipv4'); };

/** Throws unless the address may be opened. */
export function allowed(url: URL, hosts: string[]): void {
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:') throw new Error('only https addresses are read');
  if (url.username || url.password || (url.port && url.port !== '443')) throw new Error('an address with a password or another port is not read');
  if (isIP(host.replace(/^\[|\]$/g, '')) || !hosts.includes(host)) throw new Error(`${host} is not on the list of allowed hosts`);
}

// The name is looked up once and the connection goes to exactly that address, so it cannot change in between.
const safe: LookupFunction = (host, options, done) => lookup(host, { ...options, all: true }, (error, list) => {
  if (error) return done(error, '', 0);
  if (!list.length || list.some((a) => isInside(a.address))) return done(new Error(`${host} leads into a private network`), '', 0);
  if (options.all) done(null, list); else done(null, list[0]!.address, list[0]!.family);
});

export const LARGEST = 1_000_000;
export type Loaded = { status: number; to: string; type: string; body: string };

/** Reads a stream, but never more than it may have. */
export async function collect(stream: AsyncIterable<Buffer>, most = LARGEST): Promise<string> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const d of stream) { size += d.length; if (size > most) throw new Error(`the page is larger than ${most / 1_000_000} MB`); parts.push(d); }
  return Buffer.concat(parts).toString('utf8');
}

function get(url: URL): Promise<Loaded> {
  return new Promise((yes, no) => {
    const req = request(url, { lookup: safe, headers: { accept: 'text/html, text/plain', 'user-agent': 'TENET/1' }, signal: AbortSignal.timeout(15_000) }, (res) => {
      collect(res).then((body) => yes({ status: res.statusCode ?? 0, to: res.headers.location ?? '', type: res.headers['content-type'] ?? '', body }), (e: Error) => { req.destroy(); no(e); });
    });
    req.on('error', no);
    req.end();
  });
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const HIDE = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head', 'del', 's', 'strike']), BREAK = /^(?:br|p|div|li|tr|h[1-6]|section|article|table|ul|ol|dt|dd|blockquote|pre|header|footer|main|nav|aside)$/;

/** The readable text of a page, in one walk from its first to its last sign. */
export function pageText(html: string): string {
  const low = html.toLowerCase();
  let out = '', at = 0, close = -1;
  while (at < html.length) {
    const open = html.indexOf('<', at);
    if (open < 0) { out += html.slice(at); break; }
    out += html.slice(at, open);
    if (html.startsWith('<!--', open)) { const end = html.indexOf('-->', open + 4); at = end < 0 ? html.length : end + 3; out += ' '; continue; }
    if (close <= open) close = html.indexOf('>', open + 1);
    if (close < 0) { out += html.slice(open); break; }
    const [, end = '', name = ''] = /^<(\/?)([a-z][a-z0-9]*)/.exec(low.slice(open, open + 24)) ?? [];
    if (!name && !/[!?/]/.test(html[open + 1] ?? '')) { out += '<'; at = open + 1; continue; }
    if (HIDE.has(name) && !end) { const last = low.indexOf(`</${name}`, close), stop = last < 0 ? -1 : html.indexOf('>', last); at = stop < 0 ? html.length : stop + 1; out += ' '; continue; }
    out += BREAK.test(name) ? '\n' : ' '; at = close + 1;
  }
  return out.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{1,10}));/gi, (all, d, x, n) => { if (n) return NAMED[n.toLowerCase()] ?? all; const c = d ? Number(d) : parseInt(x, 16); return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : ''; })
    .split('\n').map((r) => r.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n');
}

/** Reads a page. Every address on the way is checked, also the one a redirect leads to. */
export async function readPage(address: string, hosts: string[], load: (url: URL) => Promise<Loaded> = get): Promise<{ address: string; text: string }> {
  let url = new URL(address);
  for (let hop = 0; hop < 4; hop++) {
    allowed(url, hosts);
    const res = await load(url);
    if (res.status >= 300 && res.status < 400 && res.to) { url = new URL(res.to, url); continue; }
    if (res.status !== 200) throw new Error(`${url.hostname} answered ${res.status}`);
    if (!/^text\/(?:html|plain)\b/i.test(res.type)) throw new Error(`${url.hostname} sent ${res.type || 'something without a type'}, not a readable page`);
    return { address: url.href, text: /^text\/html/i.test(res.type) ? pageText(res.body) : res.body };
  }
  throw new Error('the page leads from one address to the next without an end');
}
