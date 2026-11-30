# Plateforme Événementielle

Plateforme web de gestion d'événements pour le club : participants (import Excel), QR codes, badges PDF et contrôle d'accès par scan caméra avec sessions de scan indépendantes, détection des doublons et statistiques.

Stack : Next.js 16 · TypeScript · PostgreSQL · Drizzle ORM · Zod · Better Auth · Vercel Blob · pnpm.
Documentation : [`Guide.md`](Guide.md) (conventions) · [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/DATABASE.md`](docs/DATABASE.md) · [`docs/API.md`](docs/API.md).

## Prérequis

- **Git** et un compte GitHub avec accès à l'organisation
- **Node.js 20.9 ou plus** (LTS 22 ou 24 conseillée)
- **pnpm** : `npm install -g pnpm`
- **PostgreSQL 14 ou plus**, accessible en local (voir ci-dessous)
- **VS Code** (extensions conseillées : ESLint, Prettier, Tailwind CSS IntelliSense) et **Claude Code**
- Optionnel : un client d'API (Bruno ou Postman), un smartphone pour tester le scan

## Installation

```bash
git clone <url-du-depot>
cd PlateformeEvenementielle
pnpm install
```

Sous Windows PowerShell, créez le fichier local de configuration avec :

```powershell
Copy-Item .env.example .env.local
```

Ouvrez ensuite `.env.local` dans VS Code et renseignez les valeurs ci-dessous. Ne partagez pas ce fichier et ne le commitez pas.

### Base PostgreSQL locale

Au choix (l'hébergement final n'est pas décidé : le projet n'a besoin que d'une `DATABASE_URL`) :

- **PostgreSQL installé sur votre machine** : créez une base vide, par exemple `plateforme_evenementielle`.
- **Docker** (optionnel) :
  ```bash
  docker run --name plateforme-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=plateforme_evenementielle -p 5432:5432 -d postgres:16
  ```
- **Un PostgreSQL hébergé** (Neon, Supabase, Vercel Postgres…) : copiez son URL de connexion.

La création de la base ne crée pas forcément un utilisateur PostgreSQL nommé `postgres` ni son mot de passe. Vérifiez le nom d'utilisateur, le mot de passe et le port utilisés lors de l'installation de PostgreSQL, puis adaptez cette ligne dans `.env.local` :

```dotenv
DATABASE_URL=postgresql://postgres:VOTRE_MOT_DE_PASSE@localhost:5432/plateforme_evenementielle
```

Remplacez `postgres` si votre utilisateur PostgreSQL a un autre nom et remplacez `VOTRE_MOT_DE_PASSE` par son mot de passe. Si votre mot de passe contient des caractères comme `@`, `:`, `/` ou `#`, encodez-les pour une URL (par exemple `@` devient `%40`).

## Variables d'environnement

Pour travailler en local, les deux seules valeurs nécessaires sont `DATABASE_URL` et `BETTER_AUTH_SECRET`. Générez un secret avec Node.js dans PowerShell :

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Copiez le résultat dans `.env.local`, par exemple :

```dotenv
BETTER_AUTH_SECRET=COLLEZ_ICI_LE_SECRET_GENERE
```

Ne gardez pas le texte d'exemple `change-me-...` comme secret. Vous pouvez laisser les autres options commentées pour commencer.

| Variable                | Obligatoire      | Rôle                                                                                           |
| ----------------------- | ---------------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | oui              | Connexion PostgreSQL ; inclut utilisateur, mot de passe, hôte, port et nom de base              |
| `BETTER_AUTH_SECRET`    | oui              | Secret de signature des sessions, **32 caractères minimum**                                    |
| `BETTER_AUTH_URL`       | production       | URL publique de l'application (ex. `https://mon-club.vercel.app`) ; inutile en local           |
| `BLOB_READ_WRITE_TOKEN` | pour les uploads | Token Vercel Blob (fond de badge). Pas nécessaire pour lancer ou tester les autres API          |
| `SEED_ADMIN_PASSWORD`   | non              | Mot de passe du compte `admin` créé par le seed (défaut de développement indiqué dans `.env.example`) |
| `SEED_AGENT_PASSWORD`   | non              | Mot de passe du compte `agent` créé par le seed (défaut de développement indiqué dans `.env.example`) |

Les variables sont validées au démarrage (`src/lib/env.ts`) : une valeur manquante donne un message d'erreur explicite. `.env.local` n'est **jamais** commité ; toute nouvelle variable s'ajoute à `.env.example` et à `src/lib/env.ts`.

## Lancer le projet

```bash
pnpm db:migrate      # crée les tables dans plateforme_evenementielle
pnpm dev             # démarre l'app sur http://localhost:3000
```

Pour avoir des comptes et données de test, lancez `pnpm db:seed` une fois. **Attention : le seed efface les comptes et événements existants dans cette base avant d'ajouter les données de démo.** Il est réservé au développement et ne doit jamais être lancé sur une base contenant des données à conserver. Il crée les comptes `admin` et `agent` ; les mots de passe sont ceux définis dans `.env.local` ou, par défaut, ceux indiqués dans `.env.example`.

### Tester l'API avec PowerShell

Vérifiez d'abord que le serveur fonctionne :

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

Pour tester une route protégée, connectez-vous et conservez le cookie de session dans une variable PowerShell. Remplacez le mot de passe par celui du compte `admin` créé par le seed :

```powershell
`$adminPassword = 'Admin123!'
Invoke-RestMethod -Uri 'http://localhost:3000/api/auth/login' `
  -Method Post `
  -ContentType 'application/json' `
  -Body (@{ username = 'admin'; password = $adminPassword } | ConvertTo-Json) `
  -SessionVariable apiSession

Invoke-RestMethod -Uri 'http://localhost:3000/api/events' -WebSession $apiSession`
```

Le contrat et la liste des routes sont dans [`docs/API.md`](docs/API.md). Les routes d'authentification et `/api/health` sont réelles ; plusieurs routes métier renvoient encore des données factices. Pour implémenter une route, suivez [`Guide.md`](Guide.md) §5 : le handler se trouve dans `src/app/api/`, et la logique métier et l'accès à la base dans `src/features/<feature>/service.ts` et `queries.ts`.

### Migrer et seeder la base

| Commande           | Effet                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `pnpm db:migrate`  | Applique les migrations de `src/db/migrations/` (à relancer après chaque `git pull` qui en ajoute)    |
| `pnpm db:generate` | Crée une migration après une modification de `src/db/schema.ts` (réservé aux PR de schéma)            |
| `pnpm db:seed`     | Vide les comptes et événements puis insère les données de démo. **Refuse de tourner en production**   |
| `pnpm db:studio`   | Interface web pour parcourir les tables                                                               |
| `pnpm db:push`     | Synchronise le schéma sans migration : **uniquement pour des essais jetables**, jamais pour committer |

Repartir de zéro en local : supprimez la base (ou `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`), puis `pnpm db:migrate && pnpm db:seed`.

## Vérifier son travail

```bash
pnpm lint && pnpm typecheck && pnpm build
```

## Scan par caméra : HTTPS obligatoire

Les navigateurs n'autorisent l'accès à la caméra (`getUserMedia`) que sur une **origine sécurisée**. En développement, `http://localhost` fonctionne ; **en production il faut HTTPS** (Vercel le fournit automatiquement). Pour tester le scan depuis un téléphone sur le réseau local pendant le développement, `http://<ip-de-votre-pc>:3000` sera refusé : utilisez un tunnel HTTPS (par exemple `cloudflared` ou `ngrok`) ou le navigateur du PC avec la webcam.

```bash
cloudflared tunnel --url http://localhost:3000    # affiche une adresse https://….trycloudflare.com
```

Les adresses `*.trycloudflare.com` et `*.ngrok-free.app` sont déjà autorisées en développement (`allowedDevOrigins` dans `next.config.ts`). Pour un autre service de tunnel, ajoutez son domaine à cette liste.

## Stockage des fichiers

Vercel n'a pas de disque persistant : les fichiers (fond de badge) passent par `src/lib/storage` (Vercel Blob).

1. Sur Vercel : projet → **Storage** → **Create** → **Blob** (accès public).
2. Copiez le token `BLOB_READ_WRITE_TOKEN` dans `.env.local` (et dans les variables du projet Vercel).
3. Dans le code : `getStorage().put(chemin, fichier, { contentType })` et `getStorage().delete(url)`.

Pour changer de fournisseur, il suffit d'écrire une nouvelle classe qui implémente `StorageProvider` (`src/lib/storage/types.ts`).

## Déployer sur Vercel

1. **Base de données** : créez un PostgreSQL hébergé (Neon, Supabase, Vercel Postgres…) et récupérez son URL.
2. **Projet Vercel** : importez le dépôt Git ; Vercel détecte Next.js et pnpm. Aucune commande de build particulière.
3. **Variables d'environnement** (Settings → Environment Variables, en _Production_ et _Preview_) : `DATABASE_URL`, `BETTER_AUTH_SECRET` (un secret **différent** de celui du développement), `BETTER_AUTH_URL` (l'URL publique), `BLOB_READ_WRITE_TOKEN`.
4. **Migrations** : appliquez-les depuis votre machine avec l'URL de production :
   ```bash
   DATABASE_URL="<url de production>" pnpm db:migrate
   ```
   Elles ne tournent pas automatiquement au déploiement.
5. **Premier compte administrateur** : `pnpm db:seed` est interdit en production (il efface les données). La création du premier admin en production reste **à décider** (voir la liste des points ouverts dans le récapitulatif de l'étape 6).
6. Vérifiez : `GET https://<votre-domaine>/api/health` → `{ "ok": true, "data": { "status": "ok" } }`, puis la connexion.

## Structure

Voir [`Guide.md`](Guide.md) §4 et [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Chaque fonctionnalité a son dossier dans `src/features/<feature>/` pour que chacun travaille sans marcher sur les autres.
