// Chiffrement : AES-256-GCM, clé dérivée du code par PBKDF2 (SHA-256).
// Architecture : une clé maître aléatoire chiffre les données ; cette clé maître est
// elle-même « emballée » par le code ET par la clé de secours. Changer de code ne
// nécessite donc pas de rechiffrer les données.

const te = new TextEncoder();
const td = new TextDecoder();

export const b64e = (buf) => {
  const a = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return btoa(s);
};
export const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

export async function deriveKey(secret, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export const newMasterKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

async function seal(key, bytes) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv: b64e(iv), ct: b64e(ct) };
}
async function open(key, box) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(box.iv) }, key, b64d(box.ct)));
}

export async function wrapKey(master, kek) {
  const raw = await crypto.subtle.exportKey('raw', master);
  return seal(kek, raw);
}
export async function unwrapKey(box, kek) {
  const raw = await open(kek, box);
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

export const sealJSON = (key, obj) => seal(key, te.encode(JSON.stringify(obj)));
export const openJSON = async (key, box) => JSON.parse(td.decode(await open(key, box)));

// ---------- Clé de secours (128 bits, alphabet sans caractères ambigus) ----------
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newRecoveryKey() {
  const bytes = randomBytes(16);
  let bits = 0;
  let val = 0;
  let out = '';
  for (const b of bytes) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHA[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
    val &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHA[(val << (5 - bits)) & 31];
  return out.match(/.{1,4}/g).join('-');
}

export const normalizeRecovery = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
