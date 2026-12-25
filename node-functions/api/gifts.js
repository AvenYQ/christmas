// Tencent Cloud EdgeOne Pages Node Function — 6-Char Short Gift & Photo Memory API
// Route: /api/gifts (POST to seal gift + optional compressed photo, GET ?k=<code> to unwrap)
// Uses EdgeOne Pages Blob (@edgeone/pages-blob) — zero-config, strong consistency read-after-write.

import { randomBytes } from 'node:crypto';
import { getStore } from '@edgeone/pages-blob';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const STORE_NAME = 'christmas-gifts';
const MAX_PHOTO_CHARS = 180000; // ~135 KB compressed WebP/JPEG data URL cap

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

function sanitizePhoto(raw) {
  if (typeof raw !== 'string' || !raw) return '';
  if (!/^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(raw)) return '';
  if (raw.length > MAX_PHOTO_CHARS) return '';
  return raw;
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const actNum = Number(body.act);
    const record = {
      recipient: String(body.recipient || '').trim().slice(0, 40),
      sender: String(body.sender || '').trim().slice(0, 40),
      greeting: String(body.greeting || 'Merry Christmas').trim().slice(0, 64),
      letter: String(body.letter || '').trim().slice(0, 400),
      act: Number.isInteger(actNum) && actNum >= 0 && actNum <= 5 ? actNum : 0,
      photo: sanitizePhoto(body.photo),
      createdAt: Date.now(),
    };
    const code = makeCode(6);
    const store = getStore(STORE_NAME);
    await store.set(`gifts/${code}.json`, JSON.stringify(record));
    return jsonResp({ code, backend: 'blob', hasPhoto: Boolean(record.photo) }, 200);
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
