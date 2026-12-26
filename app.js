// Interface de l'application. Les données sont dans le coffre chiffré (vault.js).

import * as V from './vault.js';
import {
  $, esc, uid, todayStr, monthKey, addMonths, monthLabel, monthShort, fmt, parseAmount, centsToInput,
  setCurrency, fmtLongDate, fmtShortDate, slug,
} from './util.js';
import { APP_NAME, APP_VERSION, ACCOUNT_TYPES, FREQUENCIES, FAMILY_KINDS, LOCK_CHOICES, PALETTE } from './config.js';
import { aggregate, balances, maps, live, emptyStat, totalBalanceAt } from './stats.js';
import { generate, nextDate, remainingInfo, freqKey, freqFields } from './recurring.js';
import { GUIDE_HTML } from './aide.js';

const root = document.getElementById('root');
const sheetRoot = document.getElementById('sheet');
const toastEl = document.getElementById('toast');
const ui = { tab: 'synthese', month: monthKey(todayStr()), q: '', acc: '', pending: false };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
let toastTimer;

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
}

// ======================================================================
// Écrans de verrouillage
// ======================================================================
function lockShell(inner) {
  root.innerHTML = `<div class="lock"><div class="lock-card"><div class="logo"></div><h1>${APP_NAME}</h1>${inner}</div></div>`;
}
const setErr = (msg) => {
  const e = $('#err');
  if (e) e.textContent = msg;
};
const busy = (on, label) => {
  const b = $('#go');
  if (!b) return;
  b.disabled = on;
  if (label) b.dataset.label = b.dataset.label || b.textContent;
  b.textContent = on ? label || 'Veuillez patienter…' : b.dataset.label || b.textContent;
};

function screenSetup() {
  lockShell(`
    <p class="muted">Choisissez un code ou une phrase de passe. Il chiffre toutes vos données. Il n'est enregistré nulle part : en cas d'oubli, seule la clé de secours qui vous sera remise ensuite permet de les retrouver.</p>
    <form id="f" class="stack">
      <label>Code ou phrase de passe<input id="p1" type="password" minlength="8" autocomplete="new-password" required></label>
      <label>Confirmer<input id="p2" type="password" autocomplete="new-password" required></label>
      <p class="hint">8 caractères minimum. Une phrase de plusieurs mots est plus sûre qu'un code court.</p>
      <p class="err" id="err" role="alert"></p>
      <button class="btn primary" id="go">Créer mon coffre</button>
    </form>
    <button class="link" id="have" type="button">J’ai déjà une sauvegarde à restaurer</button>`);
  $('#have').onclick = () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json,text/plain';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const text = await f.text();
      const pass = await askPass('Code de la sauvegarde', 'Saisissez le code qui protégeait ce fichier.');
      if (!pass) return;
      if (await V.restoreBackup(text, pass)) await enterApp();
      else setErr('Fichier invalide ou code incorrect.');
    };
    inp.click();
  };
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const p1 = $('#p1').value;
    if (p1.length < 8) return setErr('8 caractères minimum.');
    if (p1 !== $('#p2').value) return setErr('Les deux saisies sont différentes.');
    busy(true, 'Chiffrement…');
    const rec = await V.setup(p1);
    screenRecovery(rec);
  };
}

function screenRecovery(rec) {
  lockShell(`
    <p>Voici votre <strong>clé de secours</strong>. Si vous oubliez votre code, elle est le seul moyen de retrouver vos données. Notez-la sur papier et gardez-la hors de cet appareil.</p>
    <div class="reckey">${esc(rec)}</div>
    <div class="row"><button class="btn" id="copy" type="button">Copier</button><button class="btn" id="print" type="button">Imprimer</button></div>
    <label class="check"><input type="checkbox" id="ok"> J'ai noté ma clé de secours</label>
    <button class="btn primary" id="go" disabled>Continuer</button>`);
  $('#copy').onclick = () => navigator.clipboard?.writeText(rec).then(() => toast('Clé copiée.'), () => toast('Copie impossible.'));
  $('#print').onclick = () => window.print();
  $('#ok').onchange = (e) => ($('#go').disabled = !e.target.checked);
  $('#go').onclick = () => enterApp();
}

function screenUnlock() {
  lockShell(`
    <form id="f" class="stack">
      <label>Code ou phrase de passe<input id="p" type="password" autocomplete="current-password" required></label>
      <p class="err" id="err" role="alert"></p>
      <button class="btn primary" id="go">Déverrouiller</button>
    </form>
    <button class="link" id="forgot" type="button">Code oublié ?</button>`);
  $('#p').focus();
  $('#forgot').onclick = screenRecover;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    busy(true, 'Déverrouillage…');
    if (await V.unlock($('#p').value)) {
      fails = 0;
      await enterApp();
    } else {
      fails++;
      await sleep(Math.min(fails * 800, 6000));
      busy(false);
      setErr('Code incorrect.');
      $('#p').select();
    }
  };
}

function screenRecover() {
  lockShell(`
    <p class="muted">Saisissez votre clé de secours, puis choisissez un nouveau code.</p>
    <form id="f" class="stack">
      <label>Clé de secours<input id="rk" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-…" required></label>
      <label>Nouveau code (8 caractères minimum)<input id="p1" type="password" minlength="8" autocomplete="new-password" required></label>
      <label>Confirmer<input id="p2" type="password" autocomplete="new-password" required></label>
      <p class="err" id="err" role="alert"></p>
      <button class="btn primary" id="go">Récupérer mes données</button>
    </form>
    <button class="link" id="back" type="button">Retour</button>`);
  $('#back').onclick = screenUnlock;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const p1 = $('#p1').value;
    if (p1.length < 8) return setErr('8 caractères minimum.');
    if (p1 !== $('#p2').value) return setErr('Les deux codes sont différents.');
    busy(true, 'Vérification…');
    if (await V.unlockWithRecovery($('#rk').value, p1)) await enterApp();
    else {
      busy(false);
      setErr('Clé de secours incorrecte.');
    }
  };
}

function lockApp() {
  V.lock();
  closeSheet();
  screenUnlock();
}

// ======================================================================
// Démarrage
// ======================================================================
function applyTheme(s) {
  document.documentElement.dataset.theme = s.theme || 'auto';
  document.documentElement.style.setProperty('--accent', s.accent || '#0f766e');
}

async function enterApp() {
  const d = V.getData();
  setCurrency(d.settings.currency);
  applyTheme(d.settings);
  const added = generate(d);
  if (added) {
    await V.commit();
    toast(`${added} échéance${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''} pour ce mois.`);
  }
  ui.month = monthKey(todayStr());
  ui.tab = 'synthese';
  render(false);
  navigator.storage?.persist?.();
}

function startLockWatcher() {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (!V.isUnlocked()) return;
    if (document.hidden) {
      hiddenAt = Date.now();
    } else if (hiddenAt) {
      const mins = V.getData().settings.lockMinutes ?? 5;
      if (Date.now() - hiddenAt >= mins * 60000) lockApp();
      hiddenAt = 0;
    }
  });
}

// ======================================================================
// Aide : feuilles modales
// ======================================================================
let sheetOnClose = null;

function openSheet(html, mount) {
  sheetRoot.innerHTML = `<div class="overlay" data-close></div><div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  sheetRoot.classList.add('open');
  document.body.classList.add('noscroll');
  sheetRoot.onclick = (e) => {
    if (e.target.dataset && e.target.dataset.close !== undefined) closeSheet();
  };
  if (mount) mount($('.sheet', sheetRoot));
}

function closeSheet() {
  const cb = sheetOnClose;
  sheetOnClose = null;
  sheetRoot.classList.remove('open');
  sheetRoot.innerHTML = '';
  document.body.classList.remove('noscroll');
  if (cb) cb();
}

const sheetHead = (title) => `<div class="sheet-head"><h2>${title}</h2><button class="x" data-close aria-label="Fermer" type="button">×</button></div>`;

function askPass(title, message) {
  return new Promise((resolve) => {
    sheetOnClose = () => resolve(null);
    openSheet(
      `${sheetHead(esc(title))}<form id="f" class="stack"><p class="muted">${esc(message)}</p>
       <label>Code<input id="p" type="password" autocomplete="current-password" required></label>
       <button class="btn primary">Valider</button></form>`,
      (el) => {
        $('#p', el).focus();
        $('#f', el).onsubmit = (e) => {
          e.preventDefault();
          const v = $('#p', el).value;
          sheetOnClose = null;
          closeSheet();
          resolve(v);
        };
      },
    );
  });
}

async function saveFile(name, mime, text) {
  const file = new File([text], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

// ======================================================================
// Rendu général
// ======================================================================
const ICONS = {
  synthese: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  operations: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  echeances: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3"/>',
  comptes: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2"/>',
  reglages: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
};
const TABS = [
  ['synthese', 'Synthèse'],
  ['operations', 'Opérations'],
  ['echeances', 'Échéanciers'],
  ['comptes', 'Comptes'],
  ['reglages', 'Réglages'],
];

function render(keepScroll = true) {
  const d = V.getData();
  if (!d) return;
  const y = window.scrollY;
  const title = TABS.find((t) => t[0] === ui.tab)[1];
  const nav =
    ui.tab === 'synthese' || ui.tab === 'operations'
      ? `<div class="mnav"><button data-act="m-prev" aria-label="Mois précédent">‹</button><button data-act="m-now" class="mlabel">${monthLabel(ui.month)}</button><button data-act="m-next" aria-label="Mois suivant">›</button></div>`
      : '';
  root.innerHTML = `<div class="shell">
    <header class="top"><h1>${title}</h1>${nav}</header>
    <main>${VIEWS[ui.tab]()}</main>
    <nav class="tabs">${TABS.map(
      ([k, l]) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg><span>${l}</span></button>`,
    ).join('')}</nav></div>`;
  window.scrollTo(0, keepScroll ? y : 0);
}

const accName = (m, id) => (m.acc.get(id) ? m.acc.get(id).name : '—');
const accOptions = (d, selected) =>
  live(d.accounts)
    .filter((a) => !a.archived || a.id === selected)
    .map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)}</option>`)
    .join('');

// ======================================================================
// Vue : Synthèse
// ======================================================================
function chart12(agg, endKey) {
  const keys = [];
  for (let i = 11; i >= 0; i--) keys.push(addMonths(endKey, -i));
  const vals = keys.map((k) => agg.get(k) || emptyStat());
  const max = Math.max(1, ...vals.flatMap((s) => [s.rev, s.dep, Math.max(s.sav, 0)]));
  const W = 340, H = 150, top = 8, bottom = 20, bw = 7, gw = W / 12;
  const ch = H - top - bottom;
  let g = '';
  keys.forEach((k, i) => {
    const s = vals[i];
    const x0 = i * gw + (gw - (3 * bw + 4)) / 2;
    if (k === endKey) g += `<rect class="c-sel" x="${(i * gw).toFixed(1)}" y="0" width="${gw.toFixed(1)}" height="${H - bottom}" rx="3"/>`;
    [['c-rev', s.rev], ['c-dep', s.dep], ['c-sav', Math.max(s.sav, 0)]].forEach(([cls, v], j) => {
      const h = (v / max) * ch;
      g += `<rect class="${cls}" x="${(x0 + j * (bw + 2)).toFixed(1)}" y="${(top + ch - h).toFixed(1)}" width="${bw}" height="${Math.max(h, v > 0 ? 1 : 0).toFixed(1)}" rx="1.5"/>`;
    });
    g += `<text class="c-lbl" x="${(i * gw + gw / 2).toFixed(1)}" y="${H - 6}">${esc(monthShort(k).charAt(0).toUpperCase())}</text>`;
  });
  g += `<line class="c-axis" x1="0" x2="${W}" y1="${top + ch}" y2="${top + ch}"/>`;
  const tot = vals.reduce((a, s) => ({ rev: a.rev + s.rev, dep: a.dep + s.dep, sav: a.sav + s.sav, savDone: a.savDone + s.savDone }), { rev: 0, dep: 0, sav: 0, savDone: 0 });
  return { svg: `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Évolution sur 12 mois">${g}</svg>`, tot };
}

function viewSynthese() {
  const d = V.getData();
  const agg = aggregate(d);
  const m = maps(d);
  const s = agg.get(ui.month) || emptyStat();
  const endBal = totalBalanceAt(d, ui.month);
  const startBal = totalBalanceAt(d, addMonths(ui.month, -1));
  const reste = s.rev - s.fixed;
  const taux = s.rev > 0 ? Math.round((Math.max(s.sav, 0) / s.rev) * 100) : null;

  const fams = [...s.fam.entries()].sort((a, b) => b[1] - a[1]);
  const famHtml = fams.length
    ? fams
        .map(([id, c]) => {
          const f = m.fam.get(id);
          const pct = (c / (s.dep || 1)) * 100;
          return `<div class="bar-row"><div class="bar-head"><span>${esc(f ? f.name : 'Non classé')}</span><span>${fmt(c)} <small>${Math.round(pct)} %</small></span></div><div class="bar"><i style="width:${pct.toFixed(1)}%;background:${f ? f.color : '#94a3b8'}"></i></div></div>`;
        })
        .join('')
    : '<p class="muted">Aucune dépense ce mois-ci.</p>';

  const { svg, tot } = chart12(agg, ui.month);
  let savAll = 0;
  agg.forEach((v) => (savAll += v.savDone));

  const last = d.meta.lastBackupAt;
  const stale = !last || Date.now() - last > 30 * 86400000;
  const banner = d.ops.length >= 10 && stale
    ? '<div class="banner">Aucune sauvegarde récente. Pensez à en faire une dans Réglages › Données.</div>'
    : '';

  return `${banner}
  <div class="kpis">
    <div class="card kpi"><div class="kpi-label">Revenus</div><div class="kpi-value pos">${fmt(s.rev)}</div><div class="kpi-sub">dont réalisé ${fmt(s.revDone)}</div></div>
    <div class="card kpi"><div class="kpi-label">Dépenses</div><div class="kpi-value neg">${fmt(s.dep)}</div><div class="kpi-sub">dont réalisé ${fmt(s.depDone)}</div></div>
    <div class="card kpi"><div class="kpi-label">Épargné / placé</div><div class="kpi-value sav">${fmt(s.sav)}</div><div class="kpi-sub">${taux === null ? 'Taux d’épargne : —' : `Taux d’épargne : ${taux} %`}</div></div>
    <div class="card kpi"><div class="kpi-label">Solde fin de mois (prévu)</div><div class="kpi-value ${endBal < 0 ? 'neg' : 'pos'}">${fmt(endBal)}</div><div class="kpi-sub">début de mois : ${fmt(startBal)}</div></div>
  </div>
  <section class="card"><h2>Reste à vivre</h2>
    <div class="big ${reste < 0 ? 'neg' : 'pos'}">${fmt(reste)}</div>
    <p class="muted">Revenus ${fmt(s.rev)} − échéances ${fmt(s.fixed)}. Autres dépenses du mois : ${fmt(s.dep - s.fixed)}.</p></section>
  <section class="card"><h2>Dépenses par famille</h2>${famHtml}</section>
  <section class="card"><h2>12 derniers mois</h2>${svg}
    <div class="legend"><span class="l-rev">Revenus</span><span class="l-dep">Dépenses</span><span class="l-sav">Épargne</span></div>
    <p class="muted">Sur la période : revenus ${fmt(tot.rev)}, dépenses ${fmt(tot.dep)}, épargné ${fmt(tot.sav)}.</p></section>
  <section class="card"><h2>Épargné et placé</h2>
    <div class="big sav">${fmt(savAll)}</div>
    <p class="muted">Total depuis le début, opérations réalisées uniquement. Compte comme épargné : les débits de la famille « Épargne & placements » et les virements vers un compte Épargne ou Placement.</p></section>`;
}

// ======================================================================
// Vue : Opérations
// ======================================================================
const OP_STATES = {
  pending: ['En attente', '<circle cx="12" cy="12" r="9"/>'],
  done: ['Validée', '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M7.5 12.5l3 3 6-6.5" stroke="var(--card)"/>'],
  invalid: ['Invalidée', '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M9 9l6 6M15 9l-6 6" stroke="var(--card)"/>'],
};

// Validée → invalidée → en attente → validée
async function cycleOp(id) {
  const d = V.getData();
  const op = d.ops.find((o) => o.id === id);
  if (!op) return;
  if (op.invalid) { op.invalid = false; op.done = false; }
  else if (op.done) { op.invalid = true; op.done = false; }
  else { op.done = true; op.invalid = false; }
  op.updatedAt = Date.now();
  await V.commit();
  refreshOpList();
}

function opRow(o, m, multi) {
  const f = m.fam.get(o.familyId);
  const sub = f && f.subs.find((x) => x.id === o.subId);
  let sign = '';
  let cls = 'neu';
  let amt = fmt(o.amount);
  if (o.type === 'credit') { sign = '+'; cls = 'pos'; }
  else if (o.type === 'debit') { sign = '−'; cls = 'neg'; }
  const parts = o.type === 'transfer'
    ? ['Virement', `${accName(m, o.accountId)} → ${accName(m, o.toAccountId)}`]
    : [f ? f.name + (sub ? ' › ' + sub.name : '') : 'Non classé', o.place, multi ? accName(m, o.accountId) : '', o.recurringId ? 'Échéancier' : ''];
  const st = o.invalid ? 'invalid' : o.done ? 'done' : 'pending';
  if (o.invalid) parts.unshift('Invalidée');
  return `<div class="op ${o.invalid ? 'invalid' : o.done ? '' : 'todo'}" data-act="op-edit" data-id="${o.id}">
    <button type="button" class="chk st-${st}" data-act="op-cycle" data-id="${o.id}" aria-label="${OP_STATES[st][0]} : toucher pour changer l’état" title="${OP_STATES[st][0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${OP_STATES[st][1]}</svg></button>
    <div class="op-main"><div class="op-label">${esc(o.label)}</div><div class="op-sub">${parts.filter(Boolean).map(esc).join(' · ')}</div></div>
    <div class="op-amt ${cls}">${sign}${amt}</div></div>`;
}

function opListHTML() {
  const d = V.getData();
  const m = maps(d);
  const multi = live(d.accounts).length > 1;
  const q = ui.q.trim().toLowerCase();
  let ops = live(d.ops).filter((o) => o.date.startsWith(ui.month));
  if (ui.acc) ops = ops.filter((o) => o.accountId === ui.acc || o.toAccountId === ui.acc);
  if (ui.pending) ops = ops.filter((o) => !o.done && !o.invalid);
  if (q) {
    ops = ops.filter((o) => {
      const f = m.fam.get(o.familyId);
      const s = f && f.subs.find((x) => x.id === o.subId);
      return [o.label, o.place, f && f.name, s && s.name, String(o.amount / 100).replace('.', ',')].some((v) => v && String(v).toLowerCase().includes(q));
    });
  }
  ops.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));

  let html = '';
  if (ui.month > monthKey(todayStr())) {
    html += '<p class="note">Les échéances de ce mois seront créées automatiquement au début du mois.</p>';
  }
  if (!ops.length) return html + '<p class="muted empty">Aucune opération pour ce mois.</p>';

  let cur = '';
  let rev = 0;
  let dep = 0;
  for (const o of ops) {
    if (o.date !== cur) {
      cur = o.date;
      html += `<h3 class="day">${esc(fmtLongDate(cur))}</h3>`;
    }
    html += opRow(o, m, multi);
    if (o.invalid) continue;
    if (o.type === 'credit') rev += o.amount;
    else if (o.type === 'debit') dep += o.amount;
  }
  return html + `<p class="foot">${ops.length} opération${ops.length > 1 ? 's' : ''} · revenus ${fmt(rev)} · dépenses ${fmt(dep)}</p>`;
}

function viewOperations() {
  const d = V.getData();
  const opts = '<option value="">Tous les comptes</option>' +
    live(d.accounts).map((a) => `<option value="${a.id}" ${ui.acc === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  return `<div class="toolbar">
      <input id="q" type="search" placeholder="Rechercher…" value="${esc(ui.q)}" aria-label="Rechercher">
      <select id="fAcc" aria-label="Filtrer par compte">${opts}</select>
      <label class="chip"><input type="checkbox" id="fPend" ${ui.pending ? 'checked' : ''}> À valider</label>
    </div>
    <div id="oplist">${opListHTML()}</div>
    <button class="fab" data-act="op-new" aria-label="Ajouter une opération">+</button>`;
}

const refreshOpList = () => {
  const el = $('#oplist');
  if (el) el.innerHTML = opListHTML();
};

// ======================================================================
// Vue : Échéanciers
// ======================================================================
function viewEcheances() {
  const d = V.getData();
  const m = maps(d);
  const today = todayStr();
  const recs = live(d.recurrings).sort((a, b) => (b.active !== false) - (a.active !== false) || a.label.localeCompare(b.label, 'fr'));
  const freq = (r) => (FREQUENCIES.find((f) => f.v === freqKey(r)) || { l: 'Mensuelle' }).l;
  let monthly = 0;
  for (const r of recs) {
    const ended = r.endDate && r.endDate < today;
    if (r.active !== false && !ended && r.type === 'debit') monthly += r.everyWeeks ? (r.amount * 52) / 12 / r.everyWeeks : r.amount / (r.everyMonths || 1);
  }
  const rows = recs.map((r) => {
    const f = m.fam.get(r.familyId);
    const sub = f && f.subs.find((x) => x.id === r.subId);
    const ended = r.endDate && r.endDate < today;
    const nd = r.active !== false && !ended ? nextDate(r, today) : null;
    const rem = remainingInfo(r, today);
    const meta = [
      ended ? 'Terminée' : r.active === false ? 'En pause' : nd ? `Prochaine : ${fmtShortDate(nd)}` : '',
      r.endDate ? `Fin : ${fmtShortDate(r.endDate)}${rem && !ended ? ` · reste ${rem.count} (≈ ${fmt(rem.total)})` : ''}` : 'Sans date de fin',
    ].filter(Boolean).join(' · ');
    return `<div class="card rec ${r.active === false || ended ? 'off' : ''}" data-act="rec-edit" data-id="${r.id}">
      <div class="rec-top"><div><b>${esc(r.label)}</b><div class="op-sub">${[f ? f.name + (sub ? ' › ' + sub.name : '') : 'Non classé', accName(m, r.accountId), freq(r)].map(esc).join(' · ')}</div></div>
      <div class="op-amt ${r.type === 'credit' ? 'pos' : 'neg'}">${r.type === 'credit' ? '+' : '−'}${fmt(r.amount)}</div></div>
      <div class="rec-meta">${esc(meta)}</div>
      <label class="chk switch"><input type="checkbox" data-act="rec-toggle" data-id="${r.id}" ${r.active !== false ? 'checked' : ''}> Active</label></div>`;
  }).join('');
  return `<p class="note">Les opérations d'un échéancier sont créées au début de chaque mois (à l'ouverture de l'application), à leur date d'échéance, non cochées (toutes les occurrences du mois pour un échéancier hebdomadaire). Vous les cochez une fois réalisées.</p>
    <div class="card"><div class="kpi-label">Charge mensuelle moyenne des échéances (dépenses)</div><div class="big neg">${fmt(Math.round(monthly))}</div></div>
    ${rows || '<p class="muted empty">Aucun échéancier. Ajoutez vos abonnements, crédits, assurances, loyers, salaires…</p>'}
    <button class="btn primary block" data-act="rec-new">+ Nouvel échéancier</button>`;
}

// ======================================================================
// Vue : Comptes
// ======================================================================
function viewComptes() {
  const d = V.getData();
  const bal = balances(d);
  const accs = live(d.accounts).sort((a, b) => !!a.archived - !!b.archived || a.name.localeCompare(b.name, 'fr'));
  let total = 0;
  let totalSav = 0;
  for (const a of accs) {
    if (a.archived) continue;
    const b = bal.get(a.id);
    total += b.done;
    if (a.type === 'epargne' || a.type === 'placement') totalSav += b.done;
  }
  const rows = accs.map((a) => {
    const b = bal.get(a.id);
    return `<div class="card acc ${a.archived ? 'off' : ''}" data-act="acc-edit" data-id="${a.id}">
      <div><b>${esc(a.name)}</b><div class="op-sub">${esc(ACCOUNT_TYPES[a.type] || a.type)}${a.archived ? ' · archivé' : ''}</div></div>
      <div class="acc-bal"><div class="big ${b.done < 0 ? 'neg' : ''}">${fmt(b.done)}</div><div class="op-sub">prévu ${fmt(b.planned)}</div></div></div>`;
  }).join('');
  return `<div class="card"><div class="kpi-label">Total des comptes (opérations réalisées)</div><div class="big">${fmt(total)}</div>
      <p class="muted">dont épargne et placements : ${fmt(totalSav)}</p></div>
    ${rows}
    <div class="row"><button class="btn primary" data-act="acc-new">+ Compte</button><button class="btn" data-act="transfer-new">Virement entre comptes</button></div>
    <p class="note">« Réalisé » = opérations cochées ; « prévu » = toutes les opérations, cochées ou non.</p>`;
}

// ======================================================================
// Vue : Réglages
// ======================================================================
function viewReglages() {
  const d = V.getData();
  const s = d.settings;
  const last = d.meta.lastBackupAt ? fmtShortDate(todayStr(new Date(d.meta.lastBackupAt))) : 'jamais';
  const fams = live(d.families);
  return `
  <section class="card"><h2>Sécurité</h2>
    <label>Verrouillage automatique<select data-act="set-lock">${LOCK_CHOICES.map(([v, l]) => `<option value="${v}" ${s.lockMinutes === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="row"><button class="btn" data-act="lock-now">Verrouiller maintenant</button><button class="btn" data-act="change-pass">Changer le code</button></div>
    <button class="btn" data-act="regen-rec">Nouvelle clé de secours</button></section>
  <section class="card"><h2>Familles et sous-catégories</h2>
    <div class="list">${fams.map((f) => `<button class="li" data-act="fam-edit" data-id="${f.id}"><i class="dot" style="background:${f.color}"></i><span>${esc(f.name)}</span><small>${esc(FAMILY_KINDS[f.kind] || '')} · ${f.subs.length}</small></button>`).join('')}</div>
    <button class="btn" data-act="fam-new">+ Nouvelle famille</button></section>
  <section class="card"><h2>Champs personnalisés</h2>
    <p class="muted">Ajoutez vos propres champs aux opérations (par exemple « Moyen de paiement »).</p>
    <div class="list">${s.customFields.map((c) => `<button class="li" data-act="cf-edit" data-id="${c.key}"><span>${esc(c.label)}</span><small>${c.type === 'number' ? 'Nombre' : 'Texte'}</small></button>`).join('')}</div>
    <button class="btn" data-act="cf-new">+ Nouveau champ</button></section>
  <section class="card"><h2>Apparence</h2>
    <label>Thème<select data-act="set-theme"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Automatique</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>Clair</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Sombre</option></select></label>
    <label>Couleur principale<input type="color" data-act="set-accent" value="${esc(s.accent)}"></label></section>
  <section class="card"><h2>Données</h2>
    <p class="muted">Dernière sauvegarde : ${esc(last)}.</p>
    <button class="btn" data-act="backup">Sauvegarde chiffrée (fichier)</button>
    <button class="btn" data-act="restore">Restaurer une sauvegarde</button>
    <button class="btn" data-act="export-csv">Exporter en CSV (Excel)</button>
    <button class="btn danger" data-act="wipe">Effacer toutes les données de cet appareil</button>
    <input type="file" id="file-restore" hidden accept=".json,application/json,text/plain"></section>
  <section class="card"><h2>Synchronisation entre appareils</h2>
    <p class="muted">Dernière synchronisation : ${d.meta.lastSyncAt ? esc(fmtShortDate(todayStr(new Date(d.meta.lastSyncAt)))) : 'jamais'}.</p>
    <p class="muted">1. Au début : « Récupérer » fusionne le fichier de synchronisation (iCloud Drive) avec cet appareil. 2. Saisissez. 3. À la fin : « Envoyer » enregistre le fichier à jour dans iCloud Drive. Fichier chiffré par votre code.</p>
    <button class="btn" data-act="sync-pull">1. Récupérer et fusionner le fichier</button>
    <button class="btn primary" data-act="sync-push">2. Envoyer le fichier à jour (iCloud Drive)</button>
    <input type="file" id="file-merge" hidden accept=".json,application/json,text/plain"></section>
  <section class="card"><h2>Aide</h2><button class="btn" data-act="help">Guide d’utilisation</button></section>
  <p class="foot">${APP_NAME} ${APP_VERSION}</p>`;
}

const VIEWS = { synthese: viewSynthese, operations: viewOperations, echeances: viewEcheances, comptes: viewComptes, reglages: viewReglages };

// ======================================================================
// Formulaires : famille / sous-catégorie
// ======================================================================
function wireFamily(el, d, famSel, subSel, kinds, famId, subId) {
  const F = $(famSel, el);
  const S = $(subSel, el);
  const fillSubs = (wanted) => {
    const f = d.families.find((x) => x.id === F.value);
    S.innerHTML = '<option value="">—</option>' + (f ? f.subs.map((s) => `<option value="${s.id}" ${s.id === wanted ? 'selected' : ''}>${esc(s.name)}</option>`).join('') : '');
    S.disabled = !f || !f.subs.length;
  };
  const fillFams = (ks, wantedFam, wantedSub) => {
    F.innerHTML = '<option value="">— Choisir —</option>' +
      live(d.families).filter((f) => ks.includes(f.kind)).map((f) => `<option value="${f.id}" ${f.id === wantedFam ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
    fillSubs(wantedSub);
  };
  F.addEventListener('change', () => fillSubs(''));
  fillFams(kinds, famId, subId);
  return { fillFams };
}
const kindsFor = (type) => (type === 'credit' ? ['income'] : ['expense', 'savings']);

// ======================================================================
// Formulaire : opération
// ======================================================================
function openOpSheet(id, preset = {}) {
  const d = V.getData();
  const accs = live(d.accounts);
  if (!accs.length) { toast('Créez d’abord un compte.'); return; }
  const existing = id ? d.ops.find((o) => o.id === id) : null;
  const defDate = ui.month === monthKey(todayStr()) ? todayStr() : `${ui.month}-01`;
  const o = existing
    ? { ...existing }
    : { type: 'debit', date: defDate, label: '', amount: 0, accountId: accs[0].id, toAccountId: '', familyId: '', subId: '', place: '', done: null, extra: {}, ...preset };
  if (o.done === null) o.done = o.date <= todayStr();
  const cfs = d.settings.customFields;
  const recent = live(d.ops).slice(-300);
  const labels = [...new Set(recent.map((x) => x.label).filter(Boolean))].slice(-100);
  const freq = new Map();
  live(d.ops).forEach((x) => x.place && freq.set(x.place, (freq.get(x.place) || 0) + 1));
  const places = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 150).map((e) => e[0]);

  const html = `${sheetHead(existing ? 'Modifier l’opération' : 'Nouvelle opération')}
  <form id="f" class="stack" autocomplete="off">
    <div class="seg">${[['debit', 'Dépense'], ['credit', 'Revenu'], ['transfer', 'Virement']].map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${o.type === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div class="grid2">
      <label>Date<input type="date" id="f-date" value="${o.date}" required></label>
      <label>Montant<input id="f-amount" inputmode="decimal" placeholder="0,00" value="${o.amount ? centsToInput(o.amount) : ''}" required></label>
    </div>
    <label>Description<input id="f-label" list="dl-labels" value="${esc(o.label)}" placeholder="Ex. Courses de la semaine"></label>
    <label><span id="lbl-acc">Compte</span><select id="f-acc">${accOptions(d, o.accountId)}</select></label>
    <label id="row-to" hidden>Compte de destination<select id="f-to">${accOptions(d, o.toAccountId)}</select></label>
    <div id="row-fam" class="grid2"><label>Famille<select id="f-fam"></select></label><label>Sous-catégorie<select id="f-sub"></select></label></div>
    <label id="row-place">Lieu<input id="f-place" list="dl-places" value="${esc(o.place || '')}" placeholder="Ex. Carrefour Lille"></label>
    ${cfs.map((c) => `<label>${esc(c.label)}<input id="cf-${c.key}" ${c.type === 'number' ? 'inputmode="decimal"' : ''} value="${esc((o.extra || {})[c.key] ?? '')}"></label>`).join('')}
    <label class="check"><input type="checkbox" id="f-done" ${o.done && !o.invalid ? 'checked' : ''} ${o.invalid ? 'disabled' : ''}> Opération réalisée (débitée ou créditée)</label>
    <label class="check"><input type="checkbox" id="f-invalid" ${o.invalid ? 'checked' : ''}> Opération invalidée</label>
    <p class="hint">Une opération invalidée reste dans la liste (barrée) mais n’est plus comptée dans les soldes ni dans la synthèse. Décochez pour la rétablir.</p>
    <p class="err" id="err" role="alert"></p>
    <div class="row"><button class="btn primary" type="submit">Enregistrer</button>${existing ? '<button class="btn danger" type="button" id="del">Supprimer</button>' : ''}</div>
  </form>
  <datalist id="dl-labels">${labels.map((l) => `<option value="${esc(l)}">`).join('')}</datalist>
  <datalist id="dl-places">${places.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>`;

  openSheet(html, (el) => {
    const typeNow = () => $('input[name=type]:checked', el).value;
    const w = wireFamily(el, d, '#f-fam', '#f-sub', kindsFor(o.type), o.familyId, o.subId);
    const refreshType = () => {
      const t = typeNow();
      $('#row-to', el).hidden = t !== 'transfer';
      $('#row-fam', el).hidden = t === 'transfer';
      $('#row-place', el).hidden = t === 'transfer';
      $('#lbl-acc', el).textContent = t === 'transfer' ? 'Compte débité' : 'Compte';
      if (t !== 'transfer') w.fillFams(kindsFor(t), $('#f-fam', el).value || o.familyId, o.subId);
      if (t === 'transfer') {
        const to = $('#f-to', el);
        if (!to.value || to.value === $('#f-acc', el).value) {
          const other = accs.find((a) => a.id !== $('#f-acc', el).value);
          if (other) to.value = other.id;
        }
      }
    };
    el.querySelectorAll('input[name=type]').forEach((r) => r.addEventListener('change', refreshType));
    refreshType();

    // Invalider une opération la rend non « réalisée » : les deux cases s'excluent.
    $('#f-invalid', el).addEventListener('change', (ev) => {
      const done = $('#f-done', el);
      if (ev.target.checked) done.checked = false;
      done.disabled = ev.target.checked;
    });

    // Pré-remplissage à partir d'une opération précédente de même description
    if (!existing) {
      $('#f-label', el).addEventListener('change', () => {
        const val = $('#f-label', el).value.trim().toLowerCase();
        if (!val || $('#f-fam', el).value) return;
        const prev = live(d.ops).filter((x) => x.label.toLowerCase() === val && x.type === typeNow()).pop();
        if (!prev) return;
        if (!$('#f-amount', el).value) $('#f-amount', el).value = centsToInput(prev.amount);
        $('#f-place', el).value = prev.place || '';
        $('#f-acc', el).value = prev.accountId;
        w.fillFams(kindsFor(typeNow()), prev.familyId, prev.subId);
      });
    }

    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const t = typeNow();
      const amount = parseAmount($('#f-amount', el).value);
      const date = $('#f-date', el).value;
      const label = $('#f-label', el).value.trim() || (t === 'transfer' ? 'Virement' : '');
      const accountId = $('#f-acc', el).value;
      const toAccountId = t === 'transfer' ? $('#f-to', el).value : '';
      if (!date) return setErr('Indiquez une date.');
      if (!label) return setErr('Indiquez une description.');
      if (!(amount > 0)) return setErr('Indiquez un montant supérieur à 0.');
      if (t === 'transfer' && accountId === toAccountId) return setErr('Choisissez deux comptes différents.');
      const extra = {};
      for (const c of cfs) {
        const raw = $(`#cf-${c.key}`, el).value.trim();
        if (raw === '') continue;
        if (c.type === 'number') {
          const n = Number(raw.replace(/\s/g, '').replace(',', '.'));
          extra[c.key] = Number.isFinite(n) ? n : raw;
        } else extra[c.key] = raw;
      }
      const rec = {
        type: t, date, label, amount, accountId, toAccountId,
        familyId: t === 'transfer' ? '' : $('#f-fam', el).value,
        subId: t === 'transfer' ? '' : $('#f-sub', el).value,
        place: t === 'transfer' ? '' : $('#f-place', el).value.trim(),
        invalid: $('#f-invalid', el).checked,
        done: $('#f-invalid', el).checked ? false : $('#f-done', el).checked,
        extra,
        updatedAt: Date.now(),
      };
      if (existing) Object.assign(existing, rec);
      else d.ops.push({ ...rec, id: uid(), createdAt: Date.now() });
      await V.commit();
      ui.month = monthKey(date);
      closeSheet();
      render();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!confirm('Supprimer cette opération ?')) return;
      existing.deleted = true;
      existing.updatedAt = Date.now();
      await V.commit();
      closeSheet();
      render();
    };
  });
}

// ======================================================================
// Formulaire : échéancier
// ======================================================================
function openRecSheet(id) {
  const d = V.getData();
  const accs = live(d.accounts);
  if (!accs.length) { toast('Créez d’abord un compte.'); return; }
  const existing = id ? d.recurrings.find((r) => r.id === id) : null;
  const r = existing
    ? { ...existing }
    : { label: '', type: 'debit', amount: 0, accountId: accs[0].id, familyId: '', subId: '', place: '', everyMonths: 1, startDate: todayStr(), endDate: '' };

  openSheet(`${sheetHead(existing ? 'Modifier l’échéancier' : 'Nouvel échéancier')}
  <form id="f" class="stack" autocomplete="off">
    <div class="seg">${[['debit', 'Dépense'], ['credit', 'Revenu']].map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${r.type === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <label>Description<input id="f-label" value="${esc(r.label)}" placeholder="Ex. Crédit auto, Netflix, Assurance habitation" required></label>
    <div class="grid2">
      <label>Montant<input id="f-amount" inputmode="decimal" placeholder="0,00" value="${r.amount ? centsToInput(r.amount) : ''}" required></label>
      <label>Périodicité<select id="f-every">${FREQUENCIES.map((f) => `<option value="${f.v}" ${freqKey(r) === f.v ? 'selected' : ''}>${f.l}</option>`).join('')}</select></label>
    </div>
    <div class="grid2">
      <label>Première échéance<input type="date" id="f-start" value="${r.startDate}" required></label>
      <label>Date de fin (facultative)<input type="date" id="f-end" value="${r.endDate || ''}"></label>
    </div>
    <label>Compte<select id="f-acc">${accOptions(d, r.accountId)}</select></label>
    <div class="grid2"><label>Famille<select id="f-fam"></select></label><label>Sous-catégorie<select id="f-sub"></select></label></div>
    <label>Lieu<input id="f-place" value="${esc(r.place || '')}"></label>
    ${existing ? '<p class="hint">Les modifications s’appliquent aussi aux opérations non cochées du mois en cours et des mois suivants. Si vous changez la périodicité ou les dates, supprimez au besoin les opérations déjà créées du mois en cours.</p>' : ''}
    <p class="err" id="err" role="alert"></p>
    <div class="row"><button class="btn primary" type="submit">Enregistrer</button>${existing ? '<button class="btn danger" type="button" id="del">Supprimer</button>' : ''}</div>
  </form>`, (el) => {
    const typeNow = () => $('input[name=type]:checked', el).value;
    const w = wireFamily(el, d, '#f-fam', '#f-sub', kindsFor(r.type), r.familyId, r.subId);
    el.querySelectorAll('input[name=type]').forEach((x) => x.addEventListener('change', () => w.fillFams(kindsFor(typeNow()), '', '')));

    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const amount = parseAmount($('#f-amount', el).value);
      const startDate = $('#f-start', el).value;
      const endDate = $('#f-end', el).value;
      const label = $('#f-label', el).value.trim();
      if (!label) return setErr('Indiquez une description.');
      if (!(amount > 0)) return setErr('Indiquez un montant supérieur à 0.');
      if (!startDate) return setErr('Indiquez la première échéance.');
      if (endDate && endDate < startDate) return setErr('La date de fin précède la première échéance.');
      const rec = {
        label, type: typeNow(), amount,
        accountId: $('#f-acc', el).value,
        familyId: $('#f-fam', el).value,
        subId: $('#f-sub', el).value,
        place: $('#f-place', el).value.trim(),
        ...freqFields($('#f-every', el).value),
        startDate, endDate,
        updatedAt: Date.now(),
      };
      const curMonth = monthKey(todayStr());
      if (existing) {
        Object.assign(existing, rec);
        for (const op of d.ops) {
          if (op.recurringId === existing.id && !op.deleted && !op.done && monthKey(op.date) >= curMonth) {
            Object.assign(op, { label: rec.label, type: rec.type, amount: rec.amount, accountId: rec.accountId, familyId: rec.familyId, subId: rec.subId, place: rec.place, updatedAt: Date.now() });
          }
        }
      } else {
        const sk = monthKey(startDate);
        d.recurrings.push({ ...rec, id: uid(), active: true, generatedFrom: sk > curMonth ? sk : curMonth, createdAt: Date.now() });
      }
      const added = generate(d);
      await V.commit();
      closeSheet();
      render();
      if (added) toast(`${added} opération${added > 1 ? 's' : ''} créée${added > 1 ? 's' : ''} pour ce mois.`);
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!confirm('Supprimer cet échéancier ? Les opérations déjà créées sont conservées.')) return;
      existing.deleted = true;
      existing.updatedAt = Date.now();
      await V.commit();
      closeSheet();
      render();
    };
  });
}

// ======================================================================
// Formulaire : compte
// ======================================================================
function openAccSheet(id) {
  const d = V.getData();
  const existing = id ? d.accounts.find((a) => a.id === id) : null;
  const a = existing ? { ...existing } : { name: '', type: 'courant', initial: 0, archived: false };
  const used = existing && d.ops.some((o) => !o.deleted && (o.accountId === id || o.toAccountId === id));
  const canDelete = existing && !used && live(d.accounts).length > 1;
  openSheet(`${sheetHead(existing ? 'Modifier le compte' : 'Nouveau compte')}
  <form id="f" class="stack" autocomplete="off">
    <label>Nom<input id="f-name" value="${esc(a.name)}" placeholder="Ex. Livret A, PEA, Espèces" required></label>
    <label>Type<select id="f-type">${Object.entries(ACCOUNT_TYPES).map(([k, l]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Solde initial<input id="f-init" inputmode="decimal" value="${centsToInput(a.initial)}"></label>
    <p class="hint">Le solde initial est le solde du compte avant votre première opération saisie. Les comptes de type Épargne ou Placement comptent comme « épargné » lors d’un virement.</p>
    ${existing ? `<label>Recaler sur le solde réel de ma banque (facultatif)<input id="f-real" inputmode="decimal" placeholder="Ex. 1 250,00"></label>
    <p class="hint">Cochez d’abord les opérations déjà passées en banque, puis saisissez le solde affiché par votre banque : le solde initial est recalculé pour que le solde « réalisé » soit identique.</p>` : ''}
    ${existing ? `<label class="check"><input type="checkbox" id="f-arch" ${a.archived ? 'checked' : ''}> Archiver (masquer dans les listes)</label>` : ''}
    <p class="err" id="err" role="alert"></p>
    <div class="row"><button class="btn primary">Enregistrer</button>${canDelete ? '<button class="btn danger" type="button" id="del">Supprimer</button>' : ''}</div>
  </form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const name = $('#f-name', el).value.trim();
      let initial = parseAmount($('#f-init', el).value || '0');
      if (!name) return setErr('Indiquez un nom.');
      if (Number.isNaN(initial)) return setErr('Solde initial invalide.');
      const realRaw = existing ? $('#f-real', el).value.trim() : '';
      if (realRaw) {
        const real = parseAmount(realRaw);
        if (Number.isNaN(real)) return setErr('Solde réel invalide.');
        // apport des opérations cochées = solde réalisé − solde initial actuel
        initial = real - (balances(d).get(id).done - existing.initial);
      }
      const rec = { name, type: $('#f-type', el).value, initial, archived: existing ? $('#f-arch', el).checked : false, updatedAt: Date.now() };
      if (existing) Object.assign(existing, rec);
      else d.accounts.push({ ...rec, id: uid(), createdAt: Date.now() });
      await V.commit();
      closeSheet();
      render();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!confirm('Supprimer ce compte ?')) return;
      existing.deleted = true;
      existing.updatedAt = Date.now();
      await V.commit();
      closeSheet();
      render();
    };
  });
}

// ======================================================================
// Formulaire : famille
// ======================================================================
function openFamSheet(id) {
  const d = V.getData();
  const existing = id ? d.families.find((f) => f.id === id) : null;
  const f = existing
    ? { ...existing, subs: existing.subs.map((s) => ({ ...s })) }
    : { name: '', kind: 'expense', color: PALETTE[d.families.length % PALETTE.length], subs: [] };
  const subRow = (s) => `<div class="subrow" data-sid="${esc(s.id || '')}"><input value="${esc(s.name)}" placeholder="Sous-catégorie"><button type="button" class="x" data-rm aria-label="Retirer">×</button></div>`;
  openSheet(`${sheetHead(existing ? 'Modifier la famille' : 'Nouvelle famille')}
  <form id="f" class="stack" autocomplete="off">
    <label>Nom<input id="f-name" value="${esc(f.name)}" required></label>
    <div class="grid2">
      <label>Type<select id="f-kind">${Object.entries(FAMILY_KINDS).map(([k, l]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Couleur<input type="color" id="f-color" value="${esc(f.color)}"></label>
    </div>
    <div><div class="lbl">Sous-catégories</div><div id="subs" class="stack">${f.subs.map(subRow).join('')}</div>
      <button type="button" class="btn" id="add-sub">+ Sous-catégorie</button></div>
    <p class="err" id="err" role="alert"></p>
    <div class="row"><button class="btn primary">Enregistrer</button>${existing ? '<button class="btn danger" type="button" id="del">Supprimer</button>' : ''}</div>
  </form>`, (el) => {
    $('#add-sub', el).onclick = () => {
      $('#subs', el).insertAdjacentHTML('beforeend', subRow({ name: '' }));
      $('#subs', el).lastElementChild.querySelector('input').focus();
    };
    el.addEventListener('click', (e) => {
      if (e.target.matches('[data-rm]')) e.target.closest('.subrow').remove();
    });
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const name = $('#f-name', el).value.trim();
      if (!name) return setErr('Indiquez un nom.');
      const subs = [...el.querySelectorAll('.subrow')]
        .map((row) => ({ name: row.querySelector('input').value.trim(), id: row.dataset.sid }))
        .filter((s) => s.name)
        .map((s) => ({ name: s.name, id: s.id || `sub-${slug(name)}-${uid().slice(0, 6)}` }));
      const rec = { name, kind: $('#f-kind', el).value, color: $('#f-color', el).value, subs, updatedAt: Date.now() };
      if (existing) Object.assign(existing, rec);
      else d.families.push({ ...rec, id: `fam-${slug(name)}-${uid().slice(0, 6)}` });
      await V.commit();
      closeSheet();
      render();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!confirm('Supprimer cette famille ? Les opérations existantes apparaîtront comme « Non classé ».')) return;
      existing.deleted = true;
      existing.updatedAt = Date.now();
      await V.commit();
      closeSheet();
      render();
    };
  });
}

// ======================================================================
// Formulaire : champ personnalisé, code
// ======================================================================
function openCfSheet(key) {
  const d = V.getData();
  const list = d.settings.customFields;
  const existing = key ? list.find((c) => c.key === key) : null;
  openSheet(`${sheetHead(existing ? 'Modifier le champ' : 'Nouveau champ')}
  <form id="f" class="stack" autocomplete="off">
    <label>Nom du champ<input id="f-label" value="${esc(existing ? existing.label : '')}" required></label>
    <label>Type<select id="f-type"><option value="text" ${existing && existing.type === 'text' ? 'selected' : ''}>Texte</option><option value="number" ${existing && existing.type === 'number' ? 'selected' : ''}>Nombre</option></select></label>
    <p class="hint">Les valeurs déjà saisies sont conservées si vous supprimez un champ : elles restent dans vos données, simplement masquées.</p>
    <p class="err" id="err" role="alert"></p>
    <div class="row"><button class="btn primary">Enregistrer</button>${existing ? '<button class="btn danger" type="button" id="del">Supprimer</button>' : ''}</div>
  </form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const label = $('#f-label', el).value.trim();
      if (!label) return setErr('Indiquez un nom.');
      if (existing) Object.assign(existing, { label, type: $('#f-type', el).value });
      else list.push({ key: `${slug(label) || 'champ'}-${uid().slice(0, 5)}`, label, type: $('#f-type', el).value });
      await V.commit();
      closeSheet();
      render();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      d.settings.customFields = list.filter((c) => c.key !== key);
      await V.commit();
      closeSheet();
      render();
    };
  });
}

function openPassSheet() {
  openSheet(`${sheetHead('Changer le code')}
  <form id="f" class="stack" autocomplete="off">
    <label>Code actuel<input id="p0" type="password" autocomplete="current-password" required></label>
    <label>Nouveau code (8 caractères minimum)<input id="p1" type="password" minlength="8" autocomplete="new-password" required></label>
    <label>Confirmer<input id="p2" type="password" autocomplete="new-password" required></label>
    <p class="err" id="err" role="alert"></p>
    <button class="btn primary" id="go">Changer le code</button>
  </form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const p1 = $('#p1', el).value;
      if (p1.length < 8) return setErr('8 caractères minimum.');
      if (p1 !== $('#p2', el).value) return setErr('Les deux saisies sont différentes.');
      busy(true, 'Veuillez patienter…');
      if (await V.changePass($('#p0', el).value, p1)) {
        closeSheet();
        toast('Code modifié.');
      } else {
        busy(false);
        setErr('Code actuel incorrect.');
      }
    };
  });
}

function showRecoverySheet(rec) {
  openSheet(`${sheetHead('Nouvelle clé de secours')}
  <p>Notez cette clé sur papier. L'ancienne clé ne fonctionne plus.</p>
  <div class="reckey">${esc(rec)}</div>
  <div class="row"><button class="btn" id="copy" type="button">Copier</button><button class="btn primary" data-close type="button">J'ai noté la clé</button></div>`, (el) => {
    $('#copy', el).onclick = () => navigator.clipboard?.writeText(rec).then(() => toast('Clé copiée.'), () => toast('Copie impossible.'));
  });
}

// ======================================================================
// Export, sauvegarde, restauration
// ======================================================================
function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function buildCSV(d) {
  const m = maps(d);
  const cfs = d.settings.customFields;
  const head = ['Date', 'Libellé', 'Montant', 'Sens', 'Compte', 'Compte destination', 'Famille', 'Sous-catégorie', 'Lieu', 'Réalisé', 'Invalidée', 'Échéancier', ...cfs.map((c) => c.label)];
  const rows = live(d.ops)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((o) => {
      const f = m.fam.get(o.familyId);
      const s = f && f.subs.find((x) => x.id === o.subId);
      const signed = o.type === 'debit' ? -o.amount : o.amount;
      const amount = (signed / 100).toFixed(2).replace('.', ',');
      const sens = o.type === 'debit' ? 'Débit' : o.type === 'credit' ? 'Crédit' : 'Virement';
      const rec = o.recurringId ? (d.recurrings.find((r) => r.id === o.recurringId) || {}).label || 'Oui' : '';
      return [
        o.date, csvCell(o.label), amount, sens, csvCell(accName(m, o.accountId)), csvCell(o.toAccountId ? accName(m, o.toAccountId) : ''),
        csvCell(f ? f.name : ''), csvCell(s ? s.name : ''), csvCell(o.place || ''), o.done ? 'Oui' : 'Non', o.invalid ? 'Oui' : 'Non', csvCell(rec),
        ...cfs.map((c) => csvCell((o.extra || {})[c.key] ?? '')),
      ].join(';');
    });
  return '\uFEFF' + [head.map(csvCell).join(';'), ...rows].join('\r\n');
}

async function doExportCSV() {
  if (!confirm('Le fichier CSV n’est pas chiffré. Le conserver dans un endroit sûr. Continuer ?')) return;
  await saveFile(`ma-compta-${todayStr()}.csv`, 'text/csv', buildCSV(V.getData()));
}

async function doBackup() {
  const text = await V.exportBackup();
  const ok = await saveFile(`ma-compta-sauvegarde-${todayStr()}.json`, 'text/plain', text);
  if (ok) {
    V.getData().meta.lastBackupAt = Date.now();
    await V.commit();
    render();
    toast('Sauvegarde enregistrée.');
  }
}

async function doRestore(file) {
  if (!file) return;
  const text = await file.text();
  if (!confirm('Restaurer cette sauvegarde remplacera toutes les données de cet appareil. Continuer ?')) return;
  const pass = await askPass('Code de la sauvegarde', 'Saisissez le code qui protégeait cette sauvegarde.');
  if (!pass) return;
  if (!(await V.restoreBackup(text, pass))) { toast('Fichier invalide ou code incorrect.'); return; }
  const d = V.getData();
  setCurrency(d.settings.currency);
  applyTheme(d.settings);
  if (generate(d)) await V.commit();
  render(false);
  toast('Sauvegarde restaurée.');
}

async function doSyncPush() {
  const text = await V.exportBackup();
  const ok = await saveFile('ma-compta-sync.json', 'text/plain', text);
  if (ok) {
    const d = V.getData();
    d.meta.lastSyncAt = Date.now();
    d.meta.lastBackupAt = Date.now();
    await V.commit();
    render();
    toast('Fichier enregistré : choisissez iCloud Drive, en remplaçant l’ancien.');
  }
}

async function doMerge(file) {
  if (!file) return;
  const text = await file.text();
  const pass = await askPass('Code du fichier', 'Saisissez le code qui protégeait ce fichier de synchronisation.');
  if (!pass) return;
  const other = await V.readBackup(text, pass);
  if (!other) { toast('Fichier invalide ou code incorrect.'); return; }
  const d = V.getData();
  if (other.createdAt !== d.createdAt &&
    !confirm('Ce fichier provient d’un coffre créé séparément de celui-ci. La fusion peut créer des doublons (comptes en double notamment). Pour un nouvel appareil, utilisez plutôt « Restaurer une sauvegarde ». Fusionner quand même ?')) return;
  const st = V.mergeData(other);
  generate(d);
  d.meta.lastSyncAt = Date.now();
  await V.commit();
  render();
  toast(`Fusion terminée : ${st.added} ajoutée${st.added > 1 ? 's' : ''}, ${st.updated} mise${st.updated > 1 ? 's' : ''} à jour.`);
}

async function doWipe() {
  if (!confirm('Toutes les données de cet appareil seront définitivement effacées. Continuer ?')) return;
  const v = prompt('Tapez EFFACER pour confirmer.');
  if (v !== 'EFFACER') return;
  await V.wipe();
  location.reload();
}

// ======================================================================
// Événements
// ======================================================================
function onClick(e) {
  if (e.target.closest('.chk') && !e.target.closest('[data-act=op-cycle]')) return;
  const el = e.target.closest('[data-act]');
  if (!el || !V.isUnlocked()) return;
  const id = el.dataset.id;
  switch (el.dataset.act) {
    case 'tab': ui.tab = el.dataset.tab; render(false); break;
    case 'm-prev': ui.month = addMonths(ui.month, -1); render(false); break;
    case 'm-next': ui.month = addMonths(ui.month, 1); render(false); break;
    case 'm-now': ui.month = monthKey(todayStr()); render(false); break;
    case 'op-cycle': cycleOp(id); break;
    case 'op-new': openOpSheet(null); break;
    case 'op-edit': openOpSheet(id); break;
    case 'transfer-new': openOpSheet(null, { type: 'transfer' }); break;
    case 'rec-new': openRecSheet(null); break;
    case 'rec-edit': openRecSheet(id); break;
    case 'acc-new': openAccSheet(null); break;
    case 'acc-edit': openAccSheet(id); break;
    case 'fam-new': openFamSheet(null); break;
    case 'fam-edit': openFamSheet(id); break;
    case 'cf-new': openCfSheet(null); break;
    case 'cf-edit': openCfSheet(id); break;
    case 'lock-now': lockApp(); break;
    case 'change-pass': openPassSheet(); break;
    case 'regen-rec':
      if (confirm('Générer une nouvelle clé de secours ? L’ancienne cessera de fonctionner.')) V.regenRecovery().then(showRecoverySheet);
      break;
    case 'export-csv': doExportCSV(); break;
    case 'backup': doBackup(); break;
    case 'restore': $('#file-restore').click(); break;
    case 'help': openSheet(`${sheetHead('Guide d’utilisation')}<div class="guide">${GUIDE_HTML}</div>`); break;
    case 'sync-pull': $('#file-merge').click(); break;
    case 'sync-push': doSyncPush(); break;
    case 'wipe': doWipe(); break;
    default: break;
  }
}

async function onChange(e) {
  const t = e.target;
  if (!V.isUnlocked()) return;
  const d = V.getData();
  const act = t.dataset && t.dataset.act;
  if (act === 'rec-toggle') {
    const r = d.recurrings.find((x) => x.id === t.dataset.id);
    if (r) {
      r.active = t.checked;
      if (t.checked) r.generatedFrom = monthKey(todayStr()); // pas de rattrapage des mois en pause
      r.updatedAt = Date.now();
      generate(d);
      await V.commit();
      render();
    }
  } else if (act === 'set-lock') {
    d.settings.lockMinutes = Number(t.value);
    await V.commit();
  } else if (act === 'set-theme') {
    d.settings.theme = t.value;
    applyTheme(d.settings);
    await V.commit();
  } else if (act === 'set-accent') {
    d.settings.accent = t.value;
    applyTheme(d.settings);
    await V.commit();
  } else if (t.id === 'fAcc') {
    ui.acc = t.value;
    refreshOpList();
  } else if (t.id === 'fPend') {
    ui.pending = t.checked;
    refreshOpList();
  } else if (t.id === 'file-merge') {
    const f = t.files && t.files[0];
    t.value = '';
    doMerge(f);
  } else if (t.id === 'file-restore') {
    const f = t.files && t.files[0];
    t.value = '';
    doRestore(f);
  }
}

function onInput(e) {
  if (e.target.id === 'q') {
    ui.q = e.target.value;
    refreshOpList();
  }
}

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  startLockWatcher();
  if (await V.isSetup()) screenUnlock();
  else screenSetup();
}

boot();
