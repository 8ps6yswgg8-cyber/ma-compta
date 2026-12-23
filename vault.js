// Coffre : gère le code, la clé de secours, le chiffrement des données et leur sauvegarde locale.
// Toutes les données de l'application vivent dans un seul objet JSON chiffré.

import * as db from './db.js';
import * as C from './crypto.js';
import { SCHEMA, defaultData, DEFAULT_SETTINGS } from './config.js';

const ITER = 600000; // dérivation du code
const REC_ITER = 100000; // dérivation de la clé de secours (déjà très aléatoire)

let master = null;
let data = null;
let chain = Promise.resolve();

export const isUnlocked = () => !!data;
export const getData = () => data;
export const isSetup = async () => !!(await db.get('meta'));

// ---------- Migrations : ajoutez ici une fonction par changement de format ----------
// Exemple (SCHEMA passe à 2) :
//   1: (d) => { d.ops.forEach((o) => { o.tags = o.tags || []; }); d.schema = 2; return d; },
const MIGRATIONS = {};

function migrate(d) {
  let guard = 0;
  while ((d.schema || 1) < SCHEMA && guard++ < 50) {
    const fn = MIGRATIONS[d.schema || 1];
    if (!fn) break;
    d = fn(d);
  }
  // Complète les champs absents (ajouts de réglages, etc.) sans toucher aux données existantes.
  d.settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) };
  for (const k of ['accounts', 'families', 'ops', 'recurrings']) d[k] = d[k] || [];
  d.meta = d.meta || {};
  d.schema = SCHEMA;
  return d;
}

// ---------- Enregistrement ----------
async function persist() {
  if (!master || !data) return;
  await db.set('vault', await C.sealJSON(master, data));
}
export function commit() {
  chain = chain.then(persist).catch((e) => console.error('Enregistrement impossible', e));
  return chain;
}
export const flush = () => chain;

// ---------- Création / ouverture ----------
export async function setup(pass) {
  const salt = C.randomBytes(16);
  const recSalt = C.randomBytes(16);
  const mk = await C.newMasterKey();
  const kek = await C.deriveKey(pass, salt, ITER);
  const recovery = C.newRecoveryKey();
  const rkek = await C.deriveKey(C.normalizeRecovery(recovery), recSalt, REC_ITER);
  const meta = {
    v: 1,
    iter: ITER,
    salt: C.b64e(salt),
    wrapPass: await C.wrapKey(mk, kek),
    recIter: REC_ITER,
    recSalt: C.b64e(recSalt),
    wrapRec: await C.wrapKey(mk, rkek),
  };
  master = mk;
  data = defaultData();
  await db.set('meta', meta);
  await persist();
  return recovery;
}

async function openWith(meta, vault, mk) {
  const d = await C.openJSON(mk, vault);
  master = mk;
  data = migrate(d);
  commit();
}

export async function unlock(pass) {
  try {
    const meta = await db.get('meta');
    const vault = await db.get('vault');
    if (!meta || !vault) return false;
    const kek = await C.deriveKey(pass, C.b64d(meta.salt), meta.iter);
    const mk = await C.unwrapKey(meta.wrapPass, kek);
    await openWith(meta, vault, mk);
    return true;
  } catch {
    return false;
  }
}

export async function unlockWithRecovery(recovery, newPass) {
  try {
    const meta = await db.get('meta');
    const vault = await db.get('vault');
    if (!meta || !vault) return false;
    const rkek = await C.deriveKey(C.normalizeRecovery(recovery), C.b64d(meta.recSalt), meta.recIter);
    const mk = await C.unwrapKey(meta.wrapRec, rkek);
    await openWith(meta, vault, mk);
    await rewrapPass(newPass);
    return true;
  } catch {
    return false;
  }
}

async function rewrapPass(newPass) {
  const meta = await db.get('meta');
  const salt = C.randomBytes(16);
  const kek = await C.deriveKey(newPass, salt, ITER);
  meta.iter = ITER;
  meta.salt = C.b64e(salt);
  meta.wrapPass = await C.wrapKey(master, kek);
  await db.set('meta', meta);
}

export async function changePass(oldPass, newPass) {
  try {
    const meta = await db.get('meta');
    const kek = await C.deriveKey(oldPass, C.b64d(meta.salt), meta.iter);
    await C.unwrapKey(meta.wrapPass, kek); // vérifie l'ancien code
  } catch {
    return false;
  }
  await rewrapPass(newPass);
  return true;
}

export async function regenRecovery() {
  const meta = await db.get('meta');
  const recovery = C.newRecoveryKey();
  const recSalt = C.randomBytes(16);
  const rkek = await C.deriveKey(C.normalizeRecovery(recovery), recSalt, REC_ITER);
  meta.recIter = REC_ITER;
  meta.recSalt = C.b64e(recSalt);
  meta.wrapRec = await C.wrapKey(master, rkek);
  await db.set('meta', meta);
  return recovery;
}

export function lock() {
  master = null;
  data = null;
}

// ---------- Sauvegarde chiffrée (fichier) ----------
export async function exportBackup() {
  await chain;
  const meta = await db.get('meta');
  const vault = await db.get('vault');
  return JSON.stringify({ app: 'ma-compta', format: 1, exportedAt: new Date().toISOString(), meta, vault });
}

export async function restoreBackup(text, pass) {
  try {
    const b = JSON.parse(text);
    if (b.app !== 'ma-compta' || !b.meta || !b.vault) return false;
    const kek = await C.deriveKey(pass, C.b64d(b.meta.salt), b.meta.iter);
    const mk = await C.unwrapKey(b.meta.wrapPass, kek);
    const d = await C.openJSON(mk, b.vault);
    await db.set('meta', b.meta);
    await db.set('vault', b.vault);
    master = mk;
    data = migrate(d);
    commit();
    return true;
  } catch {
    return false;
  }
}

// ---------- Synchronisation manuelle : lecture d'un fichier et fusion ----------
export async function readBackup(text, pass) {
  try {
    const b = JSON.parse(text);
    if (b.app !== 'ma-compta' || !b.meta || !b.vault) return null;
    const kek = await C.deriveKey(pass, C.b64d(b.meta.salt), b.meta.iter);
    const mk = await C.unwrapKey(b.meta.wrapPass, kek);
    return migrate(await C.openJSON(mk, b.vault));
  } catch {
    return null;
  }
}

// Fusion par identifiant : un élément absent est ajouté ; s'il existe des deux côtés,
// la version modifiée le plus récemment (updatedAt) est conservée. Une suppression est
// une modification (deleted + updatedAt), elle se propage donc comme les autres.
// Les réglages (apparence, champs personnalisés) ne sont pas fusionnés : ceux de l'appareil sont conservés.
export function mergeInto(target, other) {
  const stats = { added: 0, updated: 0 };
  for (const k of ['accounts', 'families', 'ops', 'recurrings']) {
    const mine = new Map(target[k].map((x, i) => [x.id, i]));
    for (const o of other[k] || []) {
      if (!mine.has(o.id)) {
        target[k].push(o);
        mine.set(o.id, target[k].length - 1);
        stats.added++;
      } else {
        const i = mine.get(o.id);
        if ((o.updatedAt || 0) > (target[k][i].updatedAt || 0)) {
          target[k][i] = o;
          stats.updated++;
        }
      }
    }
  }
  return stats;
}
export const mergeData = (other) => mergeInto(data, other);

export async function wipe() {
  await chain;
  await db.clear();
  lock();
}
