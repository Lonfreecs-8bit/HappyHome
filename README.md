# HappyHome

Le stock du foyer (frigo, congélateur, placards, ménage) et la liste de courses, à deux. PWA sombre à installer sur iPhone et iPad, qui marche hors-ligne et se synchronise via Supabase.

App en ligne : https://lonfreecs-8bit.github.io/HappyHome/

Sans Supabase, l'app s'ouvre quand même : le bouton « mode démo » remplit un foyer d'exemple qui reste sur l'appareil.

## Mettre en place Supabase (une seule fois, environ 15 minutes)

### 1. Créer le projet

1. Va sur https://supabase.com/dashboard, crée un compte puis **New project**.
2. Nom : `happyhome`, région : **West EU (Paris)** ou la plus proche, mot de passe de base : génère-le et garde-le.
3. Attends que le projet soit prêt (1 à 2 minutes).

### 2. Créer les tables

1. Menu de gauche : **SQL Editor**, puis **New query**.
2. Copie tout le contenu de [`supabase/schema.sql`](supabase/schema.sql), colle-le, clique **Run**.
3. Le message attendu est « Success. No rows returned ». Le script peut être relancé sans risque.

### 3. Connexion Google

Côté Google :

1. Va sur https://console.cloud.google.com, crée un projet (nom libre, par exemple HappyHome).
2. **APIs & Services > OAuth consent screen** : type **External**, nom de l'app HappyHome, ton e-mail. Dans **Audience**, ajoute ton adresse Gmail et celle de ton coloc comme utilisateurs de test (ou publie l'app).
3. **APIs & Services > Credentials > Create credentials > OAuth client ID** : type **Web application**.
4. Dans **Authorized redirect URIs**, colle l'adresse de rappel que Supabase affiche à l'étape suivante. Elle ressemble à `https://TON-PROJET.supabase.co/auth/v1/callback`.
5. Crée, puis copie le **Client ID** et le **Client secret**.

Côté Supabase :

1. **Authentication > Sign In / Providers > Google** : active, colle le Client ID et le Client secret, enregistre.
2. **Authentication > URL Configuration** :
   - **Site URL** : `https://lonfreecs-8bit.github.io/HappyHome/`
   - **Redirect URLs** : ajoute `https://lonfreecs-8bit.github.io/HappyHome/` (et `http://localhost:5173/HappyHome/` si tu développes en local).

### 4. Relier l'app au projet

Dans Supabase, **Project Settings > API Keys** : copie la **Project URL** (aussi dans **Data API**) et la clé **publishable** (`sb_publishable_…`, ou la clé `anon` sur un ancien projet). Ces deux valeurs sont publiques, c'est normal qu'elles soient dans l'app. Ne mets jamais la clé `secret` ou `service_role` nulle part.

Deux façons de les donner à l'app :

- **Pour de bon (recommandé)** : sur GitHub, dépôt HappyHome, **Settings > Secrets and variables > Actions > onglet Variables > New repository variable** :
  - `VITE_SUPABASE_URL` = la Project URL
  - `VITE_SUPABASE_KEY` = la clé publishable

  Puis **Actions > Publier sur GitHub Pages > Run workflow** pour republier.
- **Pour tester tout de suite** : ouvre l'app, l'écran « Relier HappyHome » demande les deux valeurs. Elles sont gardées sur cet appareil seulement.

### 5. Installer sur l'iPhone

1. Ouvre https://lonfreecs-8bit.github.io/HappyHome/ dans **Safari**.
2. Bouton Partager, puis **Sur l'écran d'accueil**.
3. Ouvre HappyHome depuis l'icône, **Continuer avec Google**, crée le foyer, donne le code à 6 caractères à ton coloc. Lui fait pareil et choisit **Rejoindre**.

## GitHub Pages

Le workflow `.github/workflows/deploy.yml` publie à chaque push sur `main`. Dans **Settings > Pages**, la source doit être **GitHub Actions**.

## Développer

```bash
npm install
npm run dev        # http://localhost:5173/HappyHome/
npm test           # règles, actions locales, schéma SQL et sécurité (Postgres en mémoire)
npm run build
```

Pour le dev local, crée un fichier `.env.local` avec `VITE_SUPABASE_URL` et `VITE_SUPABASE_KEY`.

## Comment c'est construit

- React, TypeScript, Vite, Tailwind CSS. Animations avec Motion, feuilles du bas avec Vaul, toasts avec Sonner, icônes Phosphor.
- Locale d'abord : tout est lu et écrit dans IndexedDB (Dexie). Une file d'envoi part vers Supabase dès qu'il y a du réseau ; le temps réel Supabase ramène les changements de l'autre personne.
- Les quantités sont envoyées en « +1 / −1 » (fonction `adjust_qty`) pour que deux téléphones hors-ligne ne s'écrasent pas.
- Sécurité : RLS sur toutes les tables, un foyer de 2 personnes maximum, historique non modifiable.
- Scan : `barcode-detector` (ZXing en WebAssembly, servi par l'app pour marcher hors-ligne), noms via Open Food Facts.
