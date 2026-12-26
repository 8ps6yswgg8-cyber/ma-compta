// Calculs : agrégats mensuels et soldes par compte. Tous les montants sont en centimes.

import { monthKey } from './util.js';
import { SAVINGS_ACCOUNT_TYPES } from './config.js';

export const live = (arr) => arr.filter((x) => !x.deleted);

export const maps = (d) => ({
  acc: new Map(d.accounts.map((a) => [a.id, a])),
  fam: new Map(d.families.map((f) => [f.id, f])),
});

const isSavAcc = (a) => !!a && SAVINGS_ACCOUNT_TYPES.includes(a.type);

export const emptyStat = () => ({
  rev: 0, dep: 0, sav: 0, fixed: 0,
  revDone: 0, depDone: 0, savDone: 0,
  n: 0,
  fam: new Map(),
});

// Range une opération : revenu, dépense, épargne, ou « charge fixe » (dépense issue d'un échéancier).
//  - un débit dans une famille de type « épargne » compte comme épargné, pas comme dépense ;
//  - un virement vers un compte épargne/placement compte comme épargné (et inversement en retrait).
export function classify(op, m) {
  const r = { rev: 0, dep: 0, sav: 0, fixed: 0 };
  const amt = op.amount;
  if (op.type === 'credit') {
    r.rev = amt;
  } else if (op.type === 'debit') {
    const f = m.fam.get(op.familyId);
    if (f && f.kind === 'savings') r.sav = amt;
    else {
      r.dep = amt;
      if (op.recurringId) r.fixed = amt;
    }
  } else if (op.type === 'transfer') {
    const from = isSavAcc(m.acc.get(op.accountId));
    const to = isSavAcc(m.acc.get(op.toAccountId));
    if (!from && to) r.sav = amt;
    else if (from && !to) r.sav = -amt;
  }
  return r;
}

// Agrège toutes les opérations par mois (clé AAAA-MM).
export function aggregate(d) {
  const m = maps(d);
  const out = new Map();
  for (const op of d.ops) {
    if (op.deleted || op.invalid) continue; // une opération invalidée n'est jamais comptée
    const k = monthKey(op.date);
    let s = out.get(k);
    if (!s) {
      s = emptyStat();
      out.set(k, s);
    }
    const c = classify(op, m);
    s.rev += c.rev;
    s.dep += c.dep;
    s.sav += c.sav;
    s.fixed += c.fixed;
    s.n++;
    if (op.done) {
      s.revDone += c.rev;
      s.depDone += c.dep;
      s.savDone += c.sav;
    }
    if (op.type === 'debit' && c.dep) {
      const fk = op.familyId || '';
      s.fam.set(fk, (s.fam.get(fk) || 0) + c.dep);
    }
  }
  return out;
}

// Solde par compte : « done » = opérations cochées réalisées ; « planned » = toutes les opérations.
export function balances(d) {
  const out = new Map(d.accounts.map((a) => [a.id, { done: a.initial || 0, planned: a.initial || 0 }]));
  for (const op of d.ops) {
    if (op.deleted || op.invalid) continue;
    const add =(id, delta) => {
      const b = out.get(id);
      if (!b) return;
      b.planned += delta;
      if (op.done) b.done += delta;
    };
    if (op.type === 'credit') add(op.accountId, op.amount);
    else if (op.type === 'debit') add(op.accountId, -op.amount);
    else if (op.type === 'transfer') {
      add(op.accountId, -op.amount);
      add(op.toAccountId, op.amount);
    }
  }
  return out;
}

// Solde total des comptes actifs (non archivés) à la fin du mois `key` (AAAA-MM) :
// soldes initiaux + toutes les opérations jusqu'à ce mois inclus, cochées ou non, hors invalidées.
export function totalBalanceAt(d, key) {
  const active = new Set(d.accounts.filter((a) => !a.deleted && !a.archived).map((a) => a.id));
  let t = 0;
  for (const a of d.accounts) if (active.has(a.id)) t += a.initial || 0;
  for (const op of d.ops) {
    if (op.deleted || op.invalid || monthKey(op.date) > key) continue;
    if (op.type === 'credit') {
      if (active.has(op.accountId)) t += op.amount;
    } else if (op.type === 'debit') {
      if (active.has(op.accountId)) t -= op.amount;
    } else if (op.type === 'transfer') {
      if (active.has(op.accountId)) t -= op.amount;
      if (active.has(op.toAccountId)) t += op.amount;
    }
  }
  return t;
}
