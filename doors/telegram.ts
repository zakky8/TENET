// The Telegram door. Everybody can ask. Only the owner can let it act, and only the owner can say yes to a plan.

import { join } from 'node:path';
import { pickModel } from '../engine/models.ts';
import type { Model } from '../engine/models.ts';
import { hash } from '../engine/record.ts';
import { advance, decide, deliver, noAnswer, openCase, openStep, startCase } from '../engine/run.ts';
import type { Case, State } from '../engine/run.ts';
import { withBefore } from '../engine/text.ts';
import { text } from '../engine/workspace.ts';

type Chat = { id: number; type?: string };
type Update = { update_id: number; message?: { chat: Chat; from?: { id: number; is_bot?: boolean }; text?: string }; callback_query?: { id: string; from: { id: number }; data?: string } };
type Env = Record<string, string | undefined>;
export type Call = (method: string, body: object) => Promise<unknown>;

const A_MINUTE = 6, LONGEST = 4000;

/** Cuts a long text at line ends, because one message has at most 4096 characters. */
export function pieces(body: string): string[] {
  const out: string[] = [];
  let rest = body.trim();
  while (rest.length > LONGEST) { const at = rest.lastIndexOf('\n', LONGEST), cut = at > LONGEST / 2 ? at : LONGEST; out.push(rest.slice(0, cut)); rest = rest.slice(cut).trimStart(); }
  return rest ? [...out, rest] : out;
}

/** What the door does with one message or one press of a button. Apart from the network, this is the whole door. */
export function telegram(root: string, call: Call, options: { owner: number; model: Model | null; out?: (line: string) => void }) {
  const { owner, model } = options, last = new Map<number, number[]>(), before = new Map<number, { text: string; at: number }>();
  const send = async (chat: number, body: string, more: object = {}) => { const all = pieces(body); for (const [i, p] of all.entries()) await call('sendMessage', { chat_id: chat, text: p, link_preview_options: { is_disabled: true }, ...(i === all.length - 1 ? more : {}) }); };

  /** A message to the owner that does not arrive must not change what the person who asked gets to read. */
  const tell = (body: string) => send(owner, body).catch((e: Error) => options.out?.(`telegram: the owner cannot be reached: ${e.message}`));

  async function finish(c: Case, s: State, chat: number): Promise<void> {
    if (s.state === 'finished') {
      const said = deliver(c, 'telegram'), open = /My sources do not answer this:\n([\s\S]*?)\n\n/.exec(said)?.[1];
      await send(chat, said);
      return open && owner && owner !== chat ? tell(`Case ${c.id.slice(-5)} was answered, but this stayed open:\n${open}`) : undefined;
    }
    const short = c.id.slice(-5), step = openStep(c), file = step ? join(c.dir, step.output) : '';
    if (s.state === 'waiting' && s.who === 'person' && c.ws.name === 'act' && chat === owner) {
      // the button carries the fingerprint of what the owner reads right now, so a later change cannot use this yes
      const shown = text(file), key = `${short}:${hash(shown).slice(0, 16)}`;
      return send(chat, shown.replace(/^# .*\n+/, ''), { reply_markup: { inline_keyboard: [[{ text: 'Yes, do it', callback_data: `yes:${key}` }, { text: 'No', callback_data: `no:${key}` }]] } });
    }
    await send(chat, noAnswer(root, c.id));
    if (owner && owner !== chat) await tell(`Case ${short} needs you.\n\n${text(join(c.dir, 'asked.txt'))}\n\n${s.why.map((w) => `- ${w}`).join('\n')}`);
  }

  return async function on(u: Update): Promise<void> {
    if (u.callback_query) {
      const { id, from, data = '' } = u.callback_query, m = /^(yes|no):([a-z0-9]{5}):([0-9a-f]{16})$/.exec(data);
      if (from.id !== owner || !m) return void await call('answerCallbackQuery', { callback_query_id: id, text: 'Only the owner can decide this.' });
      await call('answerCallbackQuery', { callback_query_id: id });
      const c = openCase(root, m[2]!), step = openStep(c);
      if (!step || hash(text(join(c.dir, step.output))).slice(0, 16) !== m[3]) return send(owner, 'This plan has changed or was decided before. Nothing was done.');
      decide(c, m[1] === 'yes', 'the owner, in Telegram');
      return finish(c, await advance(c, { model }), owner);
    }
    const said = u.message?.text?.trim() ?? '', chat = u.message?.chat, from = u.message?.from;
    if (!said || !chat || !from || from.is_bot || (chat.type ?? 'private') !== 'private') return;
    if (/^\/(?:start|help)\b/.test(said)) return send(chat.id, `Ask me something. I answer only what I can prove, and I show where it stands.${from.id === owner ? '\n\n/do and a request: I plan it and wait for your yes.' : ''}`);
    if (/^(?:thanks?|thank you|thx|ok(?:ay)?|great|good|nice|cool|bye|hi|hello|hey)\b[\s\p{P}\p{S}]*(?:you|very much|a lot|there)?[\s\p{P}\p{S}]*$/iu.test(said)) return send(chat.id, 'You are welcome. Ask me something whenever you like.');
    const now = Date.now(), times = (last.get(from.id) ?? []).filter((t) => now - t < 60_000);
    if (times.length >= A_MINUTE) return times.length === A_MINUTE ? (last.set(from.id, [...times, now]), send(chat.id, 'One moment please. That was a lot at once.')) : undefined;
    last.set(from.id, [...times, now]);
    if (said.length > 2000) return send(chat.id, 'That is too long for me. 2000 characters are the most.');
    const act = /^\/do(?:@\w+)?\s+([\s\S]+)$/.exec(said)?.[1];
    if (act && from.id !== owner) return send(chat.id, 'Only the owner of this bot can do that.');
    if (act && !model) return send(chat.id, 'I need a model for this. Set TENET_MODEL and start me again.');
    await call('sendChatAction', { chat_id: chat.id, action: 'typing' });
    const old = before.get(chat.id), question = withBefore(old && now - old.at < 600_000 ? old.text : '', said);
    if (!act) before.set(chat.id, { text: said, at: now });
    const c = startCase(root, act ? 'act' : 'answer', act ?? question, 'telegram');
    try { await finish(c, await advance(c, { model }), chat.id); }
    catch (e) { options.out?.(`telegram: ${(e as Error).message}`); await send(chat.id, 'Something went wrong on my side. I have not answered your question.'); }
  };
}

export async function open(root: string, env: Env = process.env, out: (line: string) => void = console.log): Promise<never> {
  const token = env.TELEGRAM_BOT_TOKEN ?? '', owner = Number(env.TELEGRAM_OWNER ?? 0) || 0, model = pickModel(env);
  if (!/^\d+:[\w-]{30,}$/.test(token)) throw new Error('TELEGRAM_BOT_TOKEN is missing. You get one from @BotFather in Telegram');
  // the address of every call holds the token, so no error may show it
  const call: Call = async (method, body) => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(70_000) }).catch(() => null);
    const j = await res?.json().catch(() => null) as { ok?: boolean; result?: unknown; description?: string } | null;
    if (!j?.ok) throw new Error(`Telegram did not take ${method}: ${j?.description ?? 'no connection'}`);
    return j.result;
  };
  const me = await call('getMe', {}) as { username?: string }, on = telegram(root, call, { owner, model, out });
  out(`The Telegram door is open: @${me.username} (${model ? `with ${model.name}` : 'exact quotes, no model'}${owner ? '' : ', no owner set, so nobody can use /do'}). Close it with Ctrl+C.`);
  for (let offset = 0; ; ) {
    try {
      const list = await call('getUpdates', { offset, timeout: 50, allowed_updates: ['message', 'callback_query'] }) as Update[];
      for (const u of list) { offset = u.update_id + 1; void on(u).catch((e: Error) => out(`telegram: ${e.message}`)); }
    } catch (e) { out(`telegram: ${(e as Error).message}`); await new Promise((r) => setTimeout(r, 5000)); }
  }
}
