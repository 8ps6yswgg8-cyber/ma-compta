// Fonctions utilitaires (dates, montants, HTML). Aucune donnée personnelle ici.

export const $ = (sel, root = document) => root.querySelector(sel);

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = () =>
  crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export const pad = (n) => String(n).padStart(2, '0');

export const slug = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// ---------- Dates (chaînes AAAA-MM-JJ, heure locale) ----------
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (dateStr) => dateStr.slice(0, 7);
export const parseMonth = (key) => {
  const [y, m] = key.split('-').map(Number);
  return { y, m };
};
export const addMonths = (key, n) => {
  const { y, m } = parseMonth(key);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
};
export const monthsBetween = (a, b) => {
  const A = parseMonth(a);
  const B = parseMonth(b);
  return (B.y - A.y) * 12 + (B.m - A.m);
};
export const daysInMonth = (key) => {
  const { y, m } = parseMonth(key);
  return new Date(y, m, 0).getDate();
};
const dateObj = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthLabel = (key) => {
  const { y, m } = parseMonth(key);
  return cap(new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1)));
};
export const monthShort = (key) => {
  const { y, m } = parseMonth(key);
  return new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(y, m - 1, 1));
};
export const fmtLongDate = (dateStr) =>
  cap(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(dateObj(dateStr)));
export const fmtShortDate = (dateStr) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(dateObj(dateStr));

// ---------- Montants (stockés en centimes, entiers) ----------
let money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const setCurrency = (code) => {
  try {
    money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: code || 'EUR' });
  } catch {
    /* on garde le format précédent */
  }
};
export const fmt = (cents) => money.format((cents || 0) / 100);
export const parseAmount = (str) => {
  const s = String(str ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (s === '') return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
export const centsToInput = (c) => ((c || 0) / 100).toFixed(2).replace('.', ',');
