// Configuration de l'application. Ce fichier est modifiable sans toucher à vos données :
// les valeurs par défaut ci-dessous ne servent qu'à la première installation.

import { uid, slug } from './util.js';

export const APP_NAME = 'Ma Compta';
export const APP_VERSION = '1.0.0';

// Version du format des données. À augmenter quand on ajoute/modifie des champs,
// en ajoutant la fonction de migration correspondante dans js/vault.js.
export const SCHEMA = 1;

export const ACCOUNT_TYPES = {
  courant: 'Compte courant',
  epargne: 'Épargne',
  placement: 'Placement',
  especes: 'Espèces',
  autre: 'Autre',
};
// Un virement vers un compte de ces types est compté comme « épargné ».
export const SAVINGS_ACCOUNT_TYPES = ['epargne', 'placement'];

export const FREQUENCIES = [
  { v: 'w1', l: 'Hebdomadaire' },
  { v: 'w2', l: 'Toutes les 2 semaines' },
  { v: 'm1', l: 'Mensuelle' },
  { v: 'm2', l: 'Tous les 2 mois' },
  { v: 'm3', l: 'Trimestrielle' },
  { v: 'm6', l: 'Semestrielle' },
  { v: 'm12', l: 'Annuelle' },
];

export const FAMILY_KINDS = {
  expense: 'Dépense',
  income: 'Revenu',
  savings: 'Épargne / placement',
};

export const LOCK_CHOICES = [
  [0, 'Immédiatement'],
  [1, 'Après 1 minute'],
  [5, 'Après 5 minutes'],
  [15, 'Après 15 minutes'],
  [60, 'Après 1 heure'],
];

export const DEFAULT_SETTINGS = {
  currency: 'EUR',
  lockMinutes: 5,
  theme: 'auto', // auto | light | dark
  accent: '#0f766e',
  customFields: [], // [{ key, label, type: 'text' | 'number' }]
};

export const PALETTE = [
  '#0f766e', '#b45309', '#1d4ed8', '#be123c', '#7c3aed', '#15803d',
  '#c2410c', '#0369a1', '#a21caf', '#4d7c0f', '#b91c1c', '#475569',
];

// Familles de départ : [nom, type, [sous-catégories]]. Tout est modifiable dans Réglages.
const DEFAULT_FAMILIES = [
  ['Logement', 'expense', ['Loyer / Crédit immobilier', 'Charges & copropriété', 'Électricité', 'Gaz', 'Eau', 'Internet / Box', 'Assurance habitation', 'Taxe foncière', 'Entretien & travaux', 'Mobilier & équipement']],
  ['Alimentation', 'expense', ['Courses', 'Restaurants', 'Boulangerie & café', 'Livraison de repas']],
  ['Voiture', 'expense', ['Carburant', 'Assurance', 'Parking & péage', 'Entretien & réparations', 'Contrôle technique', 'Crédit auto', 'Amendes']],
  ['Transports', 'expense', ['Transports en commun', 'Train & avion', 'Taxi & VTC', 'Vélo & trottinette']],
  ['Santé', 'expense', ['Médecin & spécialistes', 'Pharmacie', 'Dentiste & optique', 'Mutuelle', 'Hôpital & examens']],
  ['Abonnements & numérique', 'expense', ['Téléphone mobile', 'Streaming', 'Logiciels & cloud', 'Presse & livres']],
  ['Enfants & famille', 'expense', ['Garde & crèche', 'Scolarité', 'Activités', 'Vêtements enfants', 'Argent de poche']],
  ['Loisirs & sorties', 'expense', ['Sorties & culture', 'Sport', 'Hobbies']],
  ['Vacances & voyages', 'expense', ['Hébergement', 'Transport', 'Activités', 'Sur place']],
  ['Shopping', 'expense', ['Vêtements & chaussures', 'High-tech', 'Maison & déco', 'Cadeaux']],
  ['Soins personnels', 'expense', ['Coiffeur & beauté', 'Bien-être']],
  ['Banque & assurances', 'expense', ['Frais bancaires', 'Assurance prévoyance', 'Assurance emprunteur', 'Autres assurances']],
  ['Crédits & dettes', 'expense', ['Crédit consommation', 'Remboursement de prêt']],
  ['Impôts & taxes', 'expense', ['Impôt sur le revenu', 'Autres impôts & taxes']],
  ['Animaux', 'expense', ['Alimentation', 'Vétérinaire', 'Accessoires']],
  ['Dons & cotisations', 'expense', ['Dons', 'Cotisations & adhésions']],
  ['Divers', 'expense', ['Non classé', 'Retraits d’espèces']],
  ['Épargne & placements', 'savings', ['Livret A', 'LDDS', 'PEL / CEL', 'PEA', 'Assurance-vie', 'Épargne de précaution', 'Crypto-actifs', 'Autre placement']],
  ['Revenus', 'income', ['Salaire', 'Primes & bonus', 'Remboursements', 'Allocations & aides', 'Revenus locatifs', 'Intérêts & dividendes', 'Revenus exceptionnels', 'Autres revenus']],
];

export function defaultData() {
  const now = Date.now();
  return {
    schema: SCHEMA,
    createdAt: now,
    settings: { ...DEFAULT_SETTINGS, customFields: [] },
    accounts: [{ id: uid(), name: 'Compte courant', type: 'courant', initial: 0, archived: false, createdAt: now, updatedAt: now }],
    families: DEFAULT_FAMILIES.map(([name, kind, subs], i) => ({
      id: 'fam-' + slug(name),
      name,
      kind,
      color: PALETTE[i % PALETTE.length],
      subs: subs.map((s) => ({ id: 'sub-' + slug(name) + '-' + slug(s), name: s })),
      updatedAt: now,
    })),
    ops: [],
    recurrings: [],
    meta: { lastBackupAt: null },
  };
}
