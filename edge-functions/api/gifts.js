// Tencent Cloud EdgeOne Pages Edge Function — 6-Char Short Gift Link API
// Route: /api/gifts (POST to create 6-char code, GET ?k=<code> to read)
// Bind KV Namespace variable name as: GIFT_KV

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function makeCode(len = 6) {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[arr[i] % ALPHABET.length];
  return out;
}

function getKV(context) {
  return context?.env?.GIFT_KV || globalThis.GIFT_KV || null;
}

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestPost(context) {
  const kv = getKV(context);
  if (!kv) {
    return jsonResp({ error: 'GIFT_KV not bound' }, 503);
  }
  try {
    const body = await context.request.json();
    const record = {
      recipient: String(body.recipient || '').trim().slice(0, 40),
      sender: String(body.sender || '').trim().slice(0, 40),
      greeting: String(body.greeting || 'Merry Christmas').trim().slice(0, 64),
      letter: String(body.letter || '').trim().slice(0, 400),
      theme: String(body.theme || 'violet').trim().slice(0, 24),
      wishes: Array.isArray(body.wishes)
        ? body.wishes.slice(0, 8).map((w) => ({
            author: String(w.author || '').slice(0, 32),
            text: String(w.text || '').slice(0, 120),
          }))
        : [],
    };
    const code = makeCode(6);
    await kv.put(`gift:${code}`, JSON.stringify(record));
    return jsonResp({ code }, 200);
  } catch (err) {
    return jsonResp({ error: String(err) }, 400);
  }
}

export async function onRequestGet(context) {
  const kv = getKV(context);
  if (!kv) {
    return jsonResp({ error: 'GIFT_KV not bound' }, 503);
  }
  const url = new URL(context.request.url);
  const raw = url.searchParams.get('k') || '';
  const code = raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
  if (!code) return jsonResp({ error: 'missing code' }, 400);

  const val = await kv.get(`gift:${code}`);
  if (!val) return jsonResp({ error: 'not found' }, 404);
  try {
    const parsed = JSON.parse(val);
    return jsonResp({ code, ...parsed }, 200);
  } catch {
    return jsonResp({ error: 'corrupted' }, 500);
  }
}
