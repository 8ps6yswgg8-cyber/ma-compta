// Échéanciers : génération des opérations au début de chaque mois.
//
// Règle : à l'ouverture de l'application, on crée toutes les opérations des échéanciers
// dont l'échéance tombe dans le mois en cours (et dans les mois passés non encore traités).
// Aucune opération n'est créée pour les mois à venir : elles n'apparaissent qu'au début
// du mois concerné. Chaque opération créée a un identifiant déterministe, donc rien n'est
// jamais créé deux fois, même après une suppression.

import { uid, monthKey, addMonths, monthsBetween, daysInMonth, pad, todayStr } from './util.js';

// Date de l'échéance de r dans le mois `key`, ou null s'il n'y en a pas.
export function occurrence(r, key) {
  const start = monthKey(r.startDate);
  const diff = monthsBetween(start, key);
  if (diff < 0 || diff % (r.everyMonths || 1) !== 0) return null;
  const startDay = parseInt(r.startDate.slice(8, 10), 10);
  const date = `${key}-${pad(Math.min(startDay, daysInMonth(key)))}`;
  if (r.endDate && date > r.endDate) return null;
  return date;
}

// Crée les opérations manquantes. Retourne le nombre d'opérations ajoutées.
export function generate(d, today = todayStr()) {
  const cur = monthKey(today);
  const have = new Set(d.ops.map((o) => o.id));
  const now = Date.now();
  let added = 0;
  for (const r of d.recurrings) {
    if (r.deleted || r.active === false) continue;
    const startKey = monthKey(r.startDate);
    let k = r.generatedFrom && r.generatedFrom > startKey ? r.generatedFrom : startKey;
    for (let guard = 0; k <= cur && guard < 600; guard++, k = addMonths(k, 1)) {
      const date = occurrence(r, k);
      if (!date) continue;
      const id = `rec-${r.id}-${k}`;
      if (have.has(id)) continue;
      d.ops.push({
        id,
        type: r.type,
        date,
        label: r.label,
        amount: r.amount,
        accountId: r.accountId,
        toAccountId: '',
        familyId: r.familyId || '',
        subId: r.subId || '',
        place: r.place || '',
        done: false,
        recurringId: r.id,
        extra: {},
        createdAt: now,
        updatedAt: 0, // non modifiée : toute modification faite sur un autre appareil l'emporte à la fusion
      });
      have.add(id);
      added++;
    }
  }
  return added;
}

// Prochaine échéance à partir d'aujourd'hui (ou null).
export function nextDate(r, today = todayStr()) {
  const cur = monthKey(today);
  for (let i = 0; i < 240; i++) {
    const date = occurrence(r, addMonths(cur, i));
    if (date && date >= today) return date;
    if (r.endDate && addMonths(cur, i) > monthKey(r.endDate)) return null;
  }
  return null;
}

// Pour un échéancier avec date de fin : nombre d'échéances restantes et montant total restant.
export function remainingInfo(r, today = todayStr()) {
  if (!r.endDate) return null;
  const cur = monthKey(today);
  const endKey = monthKey(r.endDate);
  let count = 0;
  for (let k = cur, guard = 0; k <= endKey && guard < 600; guard++, k = addMonths(k, 1)) {
    const date = occurrence(r, k);
    if (date && date >= today) count++;
  }
  return { count, total: count * r.amount };
}
