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

Tant que la synchronisation n'est pas en place, **chaque appareil a sa propre copie des données**. Utilisez donc un seul appareil pour saisir, ou transférez les données par sauvegarde.

- Réglages > Données > **Sauvegarde chiffrée** : produit un fichier. Sur iPhone/iPad, choisissez « Enregistrer dans Fichiers » (iCloud Drive). Le fichier est chiffré par votre code.
- **Restaurer une sauvegarde** : sur un autre appareil (ou après réinstallation), importez le fichier et saisissez le code qui le protégeait.
- **Exporter en CSV** : pour ouvrir dans Excel. Ce fichier n'est pas chiffré.
- iOS peut effacer les données d'un site si l'application reste très longtemps inutilisée : la sauvegarde est votre filet de sécurité.

## 7. Faire évoluer l'application sans toucher à vos données

| Je veux… | Où |
|---|---|
| Changer les couleurs | `css/theme.css` (variables en haut), ou Réglages > Apparence |
| Modifier les familles et sous-catégories | Directement dans l'application : Réglages > Familles |
| Ajouter un champ aux opérations | Réglages > Champs personnalisés |
| Changer les familles proposées à la première installation | `js/config.js` (n'agit que sur une nouvelle installation) |
| Ajouter un vrai nouveau champ de données | Augmenter `SCHEMA` dans `js/config.js` et ajouter une fonction de migration dans `js/vault.js` (exemple en commentaire) |

Vos données sont séparées du code : mettre à jour les fichiers ne les efface pas.

## 8. Fonctionnement des échéanciers et limites actuelles

- Les opérations d'un échéancier sont créées au début de chaque mois, à l'ouverture de l'application, à leur date d'échéance, non cochées. Aucune n'est créée à l'avance pour les mois futurs.
- Un échéancier avec date de fin (crédit) affiche le nombre d'échéances restantes et le total restant.
- **À venir (étape 4)** : synchronisation chiffrée automatique entre vos appareils, déverrouillage par Face ID, sauvegarde automatique.
