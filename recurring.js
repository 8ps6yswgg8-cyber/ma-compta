// Échéanciers : génération des opérations au début de chaque mois.
//
// Règle : à l'ouverture de l'application, on crée toutes les opérations des échéanciers
// dont l'échéance tombe dans le mois en cours (et dans les mois passés non encore traités).
// Aucune opération n'est créée pour les mois à venir : elles n'apparaissent qu'au début
// du mois concerné. Pour un échéancier hebdomadaire, toutes les occurrences du mois sont créées d'un coup.
// Chaque opération créée a un identifiant déterministe, donc rien n'est jamais créé
// deux fois, même après une suppression.

import { monthKey, addMonths, monthsBetween, daysInMonth, pad, todayStr } from './util.js';

const DAY = 86400000;
const toDays = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
};
const fromDays = (n) => {
  const t = new Date(n * DAY);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};

// Périodicité d'un échéancier : « m1 » (mensuel), « m3 » (trimestriel)… ou « w1 » (hebdomadaire), « w2 » (toutes les 2 semaines).
export const freqKey = (r) => (r.everyWeeks ? 'w' + r.everyWeeks : 'm' + (r.everyMonths || 1));
export const freqFields = (v) =>
  v[0] === 'w' ? { everyWeeks: Number(v.slice(1)), everyMonths: 0 } : { everyWeeks: 0, everyMonths: Number(v.slice(1)) };

// Dates des échéances de r dans le mois `key` (tableau, éventuellement vide).
export function occurrences(r, key) {
  if (r.everyWeeks) {
    const s = toDays(r.startDate);
    const first = toDays(`${key}-01`);
    const last = first + daysInMonth(key) - 1;
    const step = 7 * r.everyWeeks;
    const out = [];
    for (let d = s + Math.max(0, Math.ceil((first - s) / step)) * step; d <= last; d += step) {
      const date = fromDays(d);
      if (r.endDate && date > r.endDate) break;
      out.push(date);
    }
    return out;
  }
  const diff = monthsBetween(monthKey(r.startDate), key);
  if (diff < 0 || diff % (r.everyMonths || 1) !== 0) return [];
  const startDay = parseInt(r.startDate.slice(8, 10), 10);
  const date = `${key}-${pad(Math.min(startDay, daysInMonth(key)))}`;
  return r.endDate && date > r.endDate ? [] : [date];
}

// Première échéance du mois (ou null).
export const occurrence = (r, key) => occurrences(r, key)[0] || null;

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
      for (const date of occurrences(r, k)) {
        // mensuel : un identifiant par mois (compatible avec les données existantes) ; hebdomadaire : un par date
        const id = r.everyWeeks ? `rec-${r.id}-${date}` : `rec-${r.id}-${k}`;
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
  }
  return added;
}

// Prochaine échéance à partir d'aujourd'hui (ou null).
export function nextDate(r, today = todayStr()) {
  const cur = monthKey(today);
  for (let i = 0; i < 240; i++) {
    const k = addMonths(cur, i);
    const date = occurrences(r, k).find((x) => x >= today);
    if (date) return date;
    if (r.endDate && k > monthKey(r.endDate)) return null;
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
    count += occurrences(r, k).filter((x) => x >= today).length;
  }
  return { count, total: count * r.amount };
}
