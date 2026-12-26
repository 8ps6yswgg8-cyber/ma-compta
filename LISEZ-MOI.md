# Ma Compta : guide d'utilisation

Application personnelle de gestion de comptes : opérations quotidiennes, échéanciers, comptes multiples, synthèse mensuelle. Gratuite, sans abonnement, sans compte développeur Apple. Vos données sont chiffrées et ne quittent pas votre appareil.

## 1. Ce qu'est une PWA

Une PWA est un site web que vous ajoutez à l'écran d'accueil. Il s'ouvre ensuite en plein écran, avec son icône, comme une application, et fonctionne sans connexion.

- Le **code de l'application** (les fichiers de ce dossier) est publié sur Internet. Il ne contient aucune donnée personnelle.
- Vos **données** sont stockées, chiffrées, dans la mémoire de chaque appareil. Elles ne sont jamais envoyées à un serveur.

## 2. Essayer sur votre Mac (Visual Studio Code)

1. Ouvrez le dossier `ma-compta` dans Visual Studio Code.
2. Installez l'extension **Live Server** (onglet Extensions, recherche « Live Server »).
3. Clic droit sur `index.html` > **Open with Live Server**. L'application s'ouvre dans le navigateur.
4. Créez votre code et notez la clé de secours.

Les données de ce test sont celles du navigateur de test, distinctes de celles de l'application installée plus tard.

## 3. Mettre l'application en ligne (gratuit, GitHub Pages)

Un hébergement en HTTPS est nécessaire pour installer la PWA sur iPhone et iPad.

1. Créez un compte gratuit sur github.com.
2. Créez un dépôt **public** nommé par exemple `ma-compta` (public est nécessaire pour Pages en offre gratuite ; il ne contient que le code, aucune donnée).
3. Envoyez-y le contenu du dossier (bouton « Add file > Upload files », ou depuis VS Code).
4. Dépôt > **Settings > Pages** > Source : « Deploy from a branch », branche `main`, dossier `/ (root)` > Save.
5. Après une minute, l'adresse `https://votre-nom.github.io/ma-compta/` fonctionne.

Pour modifier l'application plus tard : remplacez le fichier concerné dans le dépôt. Vos données ne sont pas touchées.

## 4. Installer sur vos appareils

**Important : faites la création du code depuis l'application installée, pas depuis un onglet Safari.** Les deux ont des mémoires séparées.

- **iPhone / iPad** : ouvrez l'adresse dans **Safari** > bouton Partager > **Sur l'écran d'accueil** > Ajouter. Ouvrez ensuite l'icône créée.
- **MacBook** : ouvrez l'adresse dans Safari > menu Fichier > **Ajouter au Dock**.

## 5. Sécurité

- Les données sont chiffrées (AES-256) avec une clé protégée par votre code. Le code n'est stocké nulle part.
- La **clé de secours** (affichée à la création) est le seul moyen de retrouver vos données si vous oubliez le code. Notez-la sur papier. Sans code ni clé, les données sont irrécupérables.
- Verrouillage automatique réglable (Réglages > Sécurité).
- Le Face ID n'est pas encore disponible : voir la section 8.

## 6. Sauvegardes : à faire régulièrement

**Chaque appareil a sa propre copie des données** : la section 10 explique comment les garder à jour.

- Réglages > Données > **Sauvegarde chiffrée** : produit un fichier. Sur iPhone/iPad, choisissez « Enregistrer dans Fichiers » (iCloud Drive). Le fichier est chiffré par votre code.
- **Restaurer une sauvegarde** : sur un autre appareil (ou après réinstallation), importez le fichier et saisissez le code qui le protégeait.
- **Exporter en CSV** : pour ouvrir dans Excel. Ce fichier n'est pas chiffré.
- iOS peut effacer les données d'un site si l'application reste très longtemps inutilisée : la sauvegarde est votre filet de sécurité.

## 7. Faire évoluer l'application sans toucher à vos données

| Je veux… | Où |
|---|---|
| Changer les couleurs | `theme.css` (variables en haut), ou Réglages > Apparence |
| Modifier les familles et sous-catégories | Directement dans l'application : Réglages > Familles |
| Ajouter un champ aux opérations | Réglages > Champs personnalisés |
| Changer les familles proposées à la première installation | `config.js` (n'agit que sur une nouvelle installation) |
| Ajouter un vrai nouveau champ de données | Augmenter `SCHEMA` dans `config.js` et ajouter une fonction de migration dans `vault.js` (exemple en commentaire) |

Vos données sont séparées du code : mettre à jour les fichiers ne les efface pas.

## 8. Fonctionnement des échéanciers et limites actuelles

- Les opérations d'un échéancier sont créées au début de chaque mois, à l'ouverture de l'application, à leur date d'échéance, non cochées. Aucune n'est créée à l'avance pour les mois futurs. Pour un échéancier hebdomadaire ou toutes les 2 semaines, toutes les occurrences du mois (4 ou 5) sont créées d'un coup, chacune à sa date.
- Un échéancier avec date de fin (crédit) affiche le nombre d'échéances restantes et le total restant.
- **À venir** : synchronisation automatique (sans geste manuel) et déverrouillage par Face ID.

## 9. Comprendre et recaler le solde d'un compte

- Dans la liste des opérations, touchez le **rond à gauche** d'une opération pour changer son état : 1er toucher = **validée** (✓, l'opération a eu lieu), 2e toucher = **invalidée** (✕, annulée : elle reste affichée, barrée, mais n'est plus comptée), 3e toucher = **en attente** (rond vide), puis le cycle recommence. Toucher le reste de la ligne ouvre l'opération pour la modifier.
- Le solde **réalisé** d'un compte = solde initial + opérations **cochées**. Le solde **prévu** = solde initial + **toutes** les opérations, cochées ou non, y compris celles à venir.
- Dans la Synthèse, **Solde fin de mois (prévu)** = total de vos comptes actifs (soldes initiaux inclus) après toutes les opérations du mois, cochées ou non. La ligne « début de mois » donne le total avant les opérations du mois. Les indicateurs Revenus, Dépenses et Reste à vivre, eux, ne portent que sur les mouvements du mois.
- Les échéanciers créent leurs opérations dès le début du mois, y compris celles dont la date est déjà passée. Si elles sont déjà passées en banque, cochez-les.
- Pour caler un compte sur votre banque : 1) cochez toutes les opérations déjà passées en banque ; 2) Comptes > touchez le compte > **Recaler sur le solde réel de ma banque**, saisissez le solde affiché par votre banque, puis Enregistrer. Le solde initial est recalculé automatiquement.
- À refaire si vous constatez un écart durable avec votre banque (opération oubliée, frais non saisis).

## 10. Synchroniser iPhone, iPad et MacBook (manuel, via iCloud Drive)

Le principe : un fichier chiffré `ma-compta-sync.json` placé dans iCloud Drive. Chaque appareil le **fusionne** avec ses propres données (rien n'est écrasé), puis le réenregistre à jour. Les ajouts, modifications et suppressions des deux côtés sont conservés ; en cas de modification de la même opération sur deux appareils, la plus récente l'emporte.

**Ajouter un nouvel appareil (une seule fois)**
1. Sur l'appareil qui contient déjà vos données : Réglages > Synchronisation > **2. Envoyer le fichier à jour**, puis « Enregistrer dans Fichiers » > iCloud Drive.
2. Sur le nouvel appareil, installez l'application (section 4) et ouvrez-la depuis son icône.
3. Sur l'écran de création, touchez **J'ai déjà une sauvegarde à restaurer**, choisissez le fichier dans iCloud Drive et saisissez le code de l'appareil d'origine. Le nouvel appareil reprend alors les mêmes données, le même code et la même clé de secours.

**Au quotidien (sur chaque appareil)**
1. Avant de saisir : Réglages > Synchronisation > **1. Récupérer et fusionner le fichier**, choisir `ma-compta-sync.json` dans iCloud Drive, saisir le code.
2. Saisissez vos opérations.
3. Après avoir saisi : **2. Envoyer le fichier à jour**, enregistrer dans iCloud Drive en **remplaçant** l'ancien fichier.

**À respecter**
- Faites toujours « Récupérer » avant « Envoyer » : sinon vous renvoyez un fichier qui ne contient pas les ajouts de l'autre appareil. Rien n'est perdu pour autant, mais ils n'apparaîtront qu'à la fusion suivante.
- Sur MacBook, l'envoi télécharge le fichier dans le dossier Téléchargements : déplacez-le dans iCloud Drive en remplaçant l'ancien.
- Les réglages (apparence, champs personnalisés) ne sont pas synchronisés ; les opérations, comptes, familles et échéanciers le sont.
- Si vous changez de code sur un appareil, saisissez à la prochaine fusion le code qui protégeait le fichier au moment de son envoi.
