// Tencent Cloud EdgeOne Pages Node Function — 6-Char Short Gift API for Violet Noel
// Route: /api/gifts (POST to create 6-char code, GET ?k=<code> to read back)
// Uses EdgeOne Pages Blob (@edgeone/pages-blob) with strong consistency read-after-write.

import { randomBytes } from 'node:crypto';
import { getStore } from '@edgeone/pages-blob';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const STORE_NAME = 'christmas-gifts';

function makeCode(len = 6) {
  const arr = randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[arr[i] % ALPHABET.length];
  return out;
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
  try {
    const body = await context.request.json();
    const wishes = Array.isArray(body.wishes)
      ? body.wishes.slice(0, 8).map((w) => ({
          author: String(w?.author || '旅人').trim().slice(0, 20),
          text: String(w?.text || '').trim().slice(0, 120),
        })).filter((w) => w.text)
      : [];

    const record = {
      recipient: String(body.recipient || '').trim().slice(0, 32),
      sender: String(body.sender || '').trim().slice(0, 32),
      greeting: String(body.greeting || 'Merry Christmas').trim().slice(0, 48),
      letter: String(body.letter || '').trim().slice(0, 240),
      theme: String(body.theme || 'violet').trim().slice(0, 24),
      wishes,
      createdAt: Date.now(),
    };

    const code = makeCode(6);
    const store = getStore(STORE_NAME);
    await store.set(`gifts/${code}.json`, JSON.stringify(record));
    return jsonResp({ code, backend: 'blob' }, 200);
  } catch (err) {
    return jsonResp({ error: String(err) }, 500);
  }
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const raw = url.searchParams.get('k') || '';
  const code = raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
  if (!code) return jsonResp({ error: 'missing code' }, 400);

  try {
    const store = getStore(STORE_NAME);
    const val = await store.get(`gifts/${code}.json`, { consistency: 'strong' });
    if (val === null || val === undefined) {
      return jsonResp({ error: 'not found' }, 404);
    }
    const parsed = typeof val === 'string' ? JSON.parse(val) : val;
    return jsonResp({ code, ...parsed }, 200);
  } catch (err) {
    return jsonResp({ error: String(err) }, 500);
  }
}
