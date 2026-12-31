// One question to a model, one answer. Two small requests with fetch, so there is no package to keep up to date.
// TENET never calls a paid model by itself: it does so only when TENET_MODEL names one.

export type Ask = { system: string; user: string };
export type Answer = { text: string; model: string; in: number; out: number };
export type Model = { name: string; ask(a: Ask): Promise<Answer> };

/** The model said no. The case waits for a person. */
export class Declined extends Error {}
export class ModelError extends Error {}

type Env = Record<string, string | undefined>;
type Json = Record<string, unknown>;
type Net = { fetch: typeof fetch; wait: (ms: number) => Promise<unknown> };

const LONGEST = 16_000, AGAIN = new Set([408, 409, 429, 500, 502, 503, 504, 529]);
const net: Net = { fetch: (...a) => fetch(...a), wait: (ms) => new Promise((r) => setTimeout(r, ms)) };

async function post(url: string, headers: Record<string, string>, body: Json, { fetch, wait }: Net): Promise<Json> {
  for (let n = 0; ; n++) {
    let res: Response | null = null, why = '';
    try { res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) }); }
    catch (e) { why = `no connection to ${new URL(url).host}: ${(e as Error).message}`; }
    if (res?.ok) return await res.json() as Json;
    if (res) why = `${new URL(url).host} answered ${res.status}: ${(await res.text()).slice(0, 300)}`;
    if (n >= 3 || (res && !AGAIN.has(res.status))) throw new ModelError(why);
    const asked = Number(res?.headers.get('retry-after'));
    await wait(asked > 0 && asked <= 60 ? asked * 1000 : 1000 * 3 ** n);
  }
}

function claude(id: string, env: Env, n: Net): Model {
  const key = env.ANTHROPIC_API_KEY, token = env.ANTHROPIC_AUTH_TOKEN;
  if (!key && !token) throw new ModelError('TENET_MODEL names a Claude model, but neither ANTHROPIC_API_KEY nor ANTHROPIC_AUTH_TOKEN is set');
  const headers: Record<string, string> = { 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01', ...(key ? { 'x-api-key': key } : { authorization: `Bearer ${token}` }) };
  return {
    name: id,
    async ask({ system, user }) {
      const r = await post('https://api.anthropic.com/v1/messages', headers, { model: id, max_tokens: LONGEST, system, messages: [{ role: 'user', content: user }], output_config: { effort: 'medium' }, fallbacks: 'default' }, n) as { content?: { type: string; text?: string }[]; stop_reason?: string; model?: string; usage?: { input_tokens?: number; output_tokens?: number } };
      if (r.stop_reason === 'refusal') throw new Declined('the model declined this question');
      if (r.stop_reason !== 'end_turn' && r.stop_reason !== 'stop_sequence') throw new ModelError(`the answer is not complete (${r.stop_reason})`);
      return { text: (r.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join(''), model: r.model ?? id, in: r.usage?.input_tokens ?? 0, out: r.usage?.output_tokens ?? 0 };
    },
  };
}

const PLACES: Record<string, { base: string; key: string; limit: string }> = {
  openai: { base: 'https://api.openai.com/v1', key: 'OPENAI_API_KEY', limit: 'max_completion_tokens' },
  ollama: { base: 'http://127.0.0.1:11434/v1', key: '', limit: 'max_tokens' },
  other: { base: '', key: 'TENET_API_KEY', limit: 'max_tokens' },
};

/** Every place that speaks the common "chat completions" form, on this computer or elsewhere. */
function chat(kind: string, id: string, env: Env, n: Net): Model {
  const place = PLACES[kind]!, base = (env.TENET_BASE_URL || place.base).replace(/\/+$/, ''), key = place.key ? env[place.key] : '';
  if (!base) throw new ModelError('TENET_MODEL=other:... also needs TENET_BASE_URL, for example https://example.com/v1');
  if (kind === 'openai' && !key) throw new ModelError('TENET_MODEL names an OpenAI model, but OPENAI_API_KEY is not set');
  return {
    name: id,
    async ask({ system, user }) {
      const r = await post(`${base}/chat/completions`, key ? { authorization: `Bearer ${key}` } : {}, { model: id, [place.limit]: LONGEST, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }, n) as { choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[]; model?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      const one = r.choices?.[0];
      if (one?.message?.refusal || one?.finish_reason === 'content_filter') throw new Declined('the model declined this question');
      if (one?.finish_reason !== 'stop') throw new ModelError(`the answer is not complete (${one?.finish_reason ?? 'empty'})`);
      return { text: one.message?.content ?? '', model: r.model ?? id, in: r.usage?.prompt_tokens ?? 0, out: r.usage?.completion_tokens ?? 0 };
    },
  };
}

/** The model named in TENET_MODEL, or null: then TENET answers with exact quotes only. */
export function pickModel(env: Env = process.env, n: Net = net): Model | null {
  const name = (env.TENET_MODEL ?? '').trim();
  if (!name || name === 'none') return null;
  const at = name.indexOf(':'), kind = at < 0 ? name : name.slice(0, at), id = at < 0 ? '' : name.slice(at + 1);
  if (kind === 'claude') return claude(id || 'claude-opus-5-6', env, n);
  if (Object.hasOwn(PLACES, kind) && id) return chat(kind, id, env, n);
  throw new ModelError(`TENET_MODEL is "${name}". It can be none, claude, claude:<model>, openai:<model>, ollama:<model> or other:<model>`);
}
