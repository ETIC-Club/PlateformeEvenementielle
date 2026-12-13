# Pages front : F1 à F7

Une section par page : le but, les fichiers, les API, l'indispensable, ce qui peut attendre, les pièges et quand c'est terminé. Le contrat exact de l'API est dans [API.md](API.md) et dans les `schemas.ts` de chaque feature.

> **Astuce** : demandez à Claude Code « lis docs/FRONT.md, la section F2, puis aide-moi à faire ma page ».

## 1. Qui fait quoi

| Page                | Branche                | Proposé à | Priorité      |
| ------------------- | ---------------------- | --------- | ------------- |
| F1 Événements       | `feat/events-ui`       | Zaki      | Indispensable |
| F2 Participants     | `feat/participants-ui` | Hani      | Indispensable |
| F7 Sessions de scan | `feat/sessions-ui`     | Ramzi     | Indispensable |
| F5 Scan             | `feat/scan-ui`         | Ramzi     | Indispensable |
| F4 QR & badges      | `feat/badges-ui`       | Zaki      | Indispensable |
| F3 Comptes          | `feat/users-ui`        | Hani      | Ensuite       |
| F6 Tableau de bord  | `feat/dashboard-ui`    | Ramzi     | Ensuite       |

Chacun fait ses pages dans l'ordre du tableau. Personne n'attend personne : une page d'un événement s'ouvre déjà par son URL (`/events/<id>/participants`), même avant les onglets de F1.

## 2. Avant de commencer

```bash
git switch main
git pull
pnpm install
```

Supprimez le dossier `.next`, puis créez votre branche (`git switch -c feat/events-ui`) et lancez `pnpm dev`. Données de test : `pnpm db:seed` (efface la base), comptes `admin` et `agent` (mots de passe : voir `.env.example`).

**Règles**

- Travaillez **seulement** dans `features/<votre feature>/components/`. Ne touchez pas aux `page.tsx`, à `src/lib/`, à `src/components/` ni à `package.json` : besoin d'un changement partagé → demandez.
- Un fichier qui utilise `useState`, `useQuery`… commence par `"use client";`.
- Textes en français. Testez en largeur **375 px** (téléphone) : aucun défilement horizontal.
- Avant la PR : `pnpm lint && pnpm typecheck && pnpm build`. Mettez une capture d'écran dans la PR.

## 3. Les briques (exemples vérifiés, à copier)

**Composants** : `Button` / `buttonVariants`, `Input`, `Label`, `Textarea`, `Select`, `Switch`, `Checkbox`, `Dialog`, `AlertDialog`, `Tabs`, `Card`, `Badge`, `Table` dans `components/ui/` ; `DataTable`, `PageHeader`, `LoadingState`, `ErrorState`, `EmptyState` dans `components/common/` ; `useZodForm`, `Form`, `TextField` dans `components/form/` ; icônes `lucide-react`, messages `toast` de `sonner`. Un lien qui ressemble à un bouton : `<Link className={buttonVariants()} href="…">`.

### Liste paginée avec recherche

```tsx
const [page, setPage] = useState(1);
const [search, setSearch] = useState("");
const [q, setQ] = useState("");
useEffect(() => {
  const timer = setTimeout(() => {
    setQ(search); // on attend 300 ms après la dernière frappe
    setPage(1);
  }, 300);
  return () => clearTimeout(timer);
}, [search]);

const query = useQuery({
  queryKey: ["events", "list", { page, q }],
  queryFn: ({ signal }) => api.getPage<EventListItemDto>("/api/events", { page, q }, signal),
  placeholderData: keepPreviousData,
});

<DataTable
  columns={[
    { key: "name", header: "Nom", cell: (event) => event.name },
    {
      key: "date",
      header: "Date",
      cell: (event) => formatDate(event.startsAt),
      className: "hidden sm:table-cell",
    },
  ]}
  rows={query.data?.items}
  meta={query.data?.meta}
  getRowId={(event) => event.id}
  onPageChange={setPage}
  isLoading={query.isLoading}
  error={query.error}
  onRetry={() => query.refetch()}
  emptyTitle="Aucun événement"
/>;
```

### Créer ou modifier (fenêtre + formulaire)

Le formulaire utilise le **même schéma Zod que l'API** : les erreurs s'affichent sous les champs toutes seules. **Après chaque changement, appelez `invalidateQueries`**, sinon la liste garde les anciennes données.

```tsx
const [open, setOpen] = useState(false);
const queryClient = useQueryClient();
const form = useZodForm(createUserSchema, {
  defaultValues: { name: "", username: "", password: "", role: "agent" },
});

async function create(values: CreateUserInput) {
  await api.post("/api/users", values);
  await queryClient.invalidateQueries({ queryKey: ["users"] });
  toast.success("Compte créé");
  form.reset();
  setOpen(false);
}

<Dialog open={open} onOpenChange={setOpen}>
  <DialogTrigger render={<Button />}>Ajouter un compte</DialogTrigger>
  <DialogContent className="max-h-[90svh] overflow-y-auto">
    <DialogHeader>
      <DialogTitle>Nouveau compte</DialogTitle>
    </DialogHeader>
    <Form form={form} onSubmit={create} submitLabel="Créer">
      <TextField form={form} name="name" label="Nom" />
      <TextField form={form} name="username" label="Identifiant" />
      <TextField form={form} name="password" label="Mot de passe" type="password" />
      {/* Rôle : voir « Liste déroulante » */}
    </Form>
  </DialogContent>
</Dialog>;
```

Pour une zone de texte : `<Textarea {...form.register("description")} />` avec un `Label`.

### Confirmer une suppression

`AlertDialogAction` ne ferme **pas** la fenêtre : fermez-la vous-même quand la suppression a réussi.

```tsx
async function remove() {
  setPending(true);
  try {
    await api.delete(`/api/events/${event.id}`);
    await queryClient.invalidateQueries({ queryKey: ["events"] });
    toast.success("Événement supprimé");
    setOpen(false);
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
  } finally {
    setPending(false);
  }
}

<AlertDialog open={open} onOpenChange={setOpen}>
  <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
    Supprimer
  </Button>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Supprimer « {event.name} » ?</AlertDialogTitle>
      <AlertDialogDescription>C&apos;est définitif.</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Annuler</AlertDialogCancel>
      <AlertDialogAction variant="destructive" disabled={pending} onClick={remove}>
        Supprimer
      </AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>;
```

### Liste déroulante et interrupteur

Donnez toujours `items` à `Select`, sinon il affiche la valeur brute (`entrance` au lieu de « Entrée »).

```tsx
const typeItems = SCAN_SESSION_TYPES.map((value) => ({
  value,
  label: SCAN_SESSION_TYPE_LABELS[value],
}));

<Controller // de react-hook-form
  control={form.control}
  name="type"
  render={({ field }) => (
    <Select items={typeItems} value={field.value} onValueChange={field.onChange}>
      <SelectTrigger className="w-full" aria-label="Type">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {typeItems.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )}
/>;

<Switch checked={session.isActive} onCheckedChange={(isActive) => toggle(session.id, isActive)} />;
```

### Fichiers : télécharger, envoyer, recevoir

```tsx
// Télécharger (QR, ZIP, export, modèle) : un simple lien <a>, pas <Link>.
<a href={`/api/events/${eventId}/qr`} className={buttonVariants({ variant: "outline" })}>
  QR (ZIP)
</a>;

// Envoyer un fichier choisi dans <Input type="file">.
const formData = new FormData();
formData.set("file", file);
const report = await api.upload<ImportReportDto>(
  `/api/events/${eventId}/participants/import`,
  formData,
  {
    params: { dryRun: true },
  },
);

// PDF reçu d'un POST (badges en lot).
const { blob, filename } = await api.postForFile(`/api/events/${eventId}/badges`, {});
const url = URL.createObjectURL(blob);
Object.assign(document.createElement("a"), { href: url, download: filename }).click();
setTimeout(() => URL.revokeObjectURL(url), 10_000);
```

### Temps réel, dates, pourcentages

```ts
useQuery({ queryKey, queryFn, refetchInterval: 5000 }); // se recharge toutes les 5 s

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );
const formatPercent = (rate: number) =>
  new Intl.NumberFormat("fr-FR", { style: "percent" }).format(rate);
```

---

## F1 : Événements (`feat/events-ui`)

**But** : l'admin voit, crée, modifie et supprime les événements ; la page d'un événement a ses onglets.

**Fichiers** : `features/events/components/` → `event-shell.tsx`, `events-view.tsx`, `event-overview-view.tsx`.

**API** : `GET` / `POST /api/events` ; `GET` / `PATCH` / `DELETE /api/events/:id` ; `GET /api/events/:id/stats`.

**Indispensable**

1. `event-shell.tsx` **en premier**, poussé tôt : nom, date, lieu, puis les onglets.
2. Liste : recherche, nom (lien vers l'événement), date, nombre d'inscrits ; création ; suppression avec confirmation.
3. Aperçu : informations, modification, chiffres (inscrits, scannés, taux) rechargés toutes les 10 s.

**Les onglets**

```tsx
const tabs = [
  ["", "Aperçu"],
  ["/participants", "Participants"],
  ["/sessions", "Sessions de scan"],
  ["/badges", "QR & badges"],
];

<nav
  aria-label="Rubriques de l'événement"
  className="mb-6 flex gap-1 overflow-x-auto border-b pb-2"
>
  {tabs.map(([path, label]) => {
    const href = `/events/${eventId}${path}`;
    const active = pathname === href; // usePathname() de next/navigation
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={buttonVariants({ variant: active ? "secondary" : "ghost" })}
      >
        {label}
      </Link>
    );
  })}
</nav>;
```

**Si le temps le permet** : choix du tri, détail par session dans l'aperçu.

**Pièges**

- La date : le champ `datetime-local` donne `2026-12-20T09:30`, l'API veut une date ISO avec fuseau.

  ```ts
  const eventFormSchema = createEventSchema.extend({
    startsAt: z.string().min(1, "La date est requise"),
  });
  // à l'envoi : { ...values, startsAt: new Date(values.startsAt).toISOString() }
  // pour pré-remplir un champ en modification :
  const toLocalInput = (iso: string) => {
    const date = new Date(iso);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  };
  ```

- En modification, mettez `description ?? ""` et `location ?? ""` dans `defaultValues`.
- La suppression efface aussi participants, sessions et scans : dites-le dans la confirmation.

**Terminé quand** : créer, modifier et supprimer marchent ; les onglets naviguent et l'onglet actif est surligné.

---

## F2 : Participants (`feat/participants-ui`)

**But** : gérer les inscrits d'un événement, les importer depuis Excel, les exporter.

**Fichiers** : `features/participants/components/participants-view.tsx` (et vos fenêtres dans le même dossier).

**API** : `GET` / `POST /api/events/:id/participants` ; `PATCH` / `DELETE /api/participants/:id` ; `GET …/participants/export?format=xlsx|csv` ; `GET …/participants/import/template` ; `POST …/participants/import?dryRun=true`.

**Indispensable**

1. Tableau : nom, prénom, email, organisation (colonnes moins utiles : `hidden md:table-cell`) ; recherche.
2. Ajouter et modifier (`createParticipantSchema`), supprimer avec confirmation.
3. Import en trois temps :
   - « Télécharger le modèle » (lien) ;
   - choisir le fichier → **aperçu** (`dryRun: true`) : nombre de lignes valides ; doublons (ligne, email, « déjà dans le fichier » ou « déjà inscrit ») ; erreurs (ligne, champ, message) ;
   - « Importer N participants » (sans `dryRun`) → résultat, `toast`, liste actualisée.
4. Boutons « Exporter Excel » et « Exporter CSV » (liens).

**Si le temps le permet** : filtre par organisation, tri.

**Pièges**

- Email déjà inscrit : l'API répond 409, le message s'affiche seul dans le formulaire.
- Mettez Excel avant CSV : en ouvrant un CSV, Excel enlève le 0 des téléphones.
- Après l'import, videz le champ fichier (`event.target.value = ""`), sinon choisir à nouveau le même fichier ne fait rien.

**Terminé quand** : un fichier avec doublons et erreurs est bien expliqué, l'aperçu n'enregistre rien, l'export se télécharge.

---

## F7 : Sessions de scan (`feat/sessions-ui`)

**But** : créer les points de contrôle (entrée, repas, atelier…) et les ouvrir ou les fermer.

**Fichiers** : `features/scan-sessions/components/sessions-view.tsx`.

**API** : `GET` / `POST /api/events/:id/scan-sessions` ; `PATCH` / `DELETE /api/scan-sessions/:id`.

**Indispensable**

1. Une carte par session : nom, type (`SCAN_SESSION_TYPE_LABELS`), « 12 / 20 », interrupteur ouvert / fermé, bouton « Scanner » (lien vers `/scan/<id>`).
2. Créer (nom et type), supprimer avec confirmation (efface son historique).

**Si le temps le permet** : renommer.

**Pièges** : un nom déjà utilisé dans l'événement donne un 409 ; en `PATCH`, envoyez seulement le champ modifié (`{ isActive: false }`) ; `refetchInterval: 10000` pour les chiffres.

**Terminé quand** : une session fermée ici fait répondre « Session fermée » au scan.

---

## F5 : Scan (`feat/scan-ui`) : la page du jour J, pensée pour téléphone

**But** : l'agent choisit un événement puis une session, et scanne les badges.

**Fichiers** : `features/scan/components/` → `scan-view.tsx`, `scan-session-view.tsx` ; réutilisez `qr-scanner.tsx` et supprimez `qr-scanner-demo.tsx`.

**API** (les seules autorisées à un agent, le reste donne 403) : `GET /api/events` ; `GET /api/events/:id/scan-sessions` ; `GET /api/scan-sessions/:id` ; `POST` et `GET …/scans` ; `GET …/participants?status=`.

**Indispensable**

1. `/scan` : les événements, le plus proche d'abord (triez dans `queryFn`), puis ses sessions **ouvertes** avec « 12 / 20 » → `/scan/<id>`.
2. Onglet « Scanner » : la caméra et un résultat **grand et coloré** :
   - vert « Accès autorisé » : nom, organisation ;
   - orange « Déjà scanné » : heure et agent du premier passage ;
   - rouge : « QR code inconnu » (`unknown_token`), « QR d'un autre événement » (`wrong_event`) ou « Session fermée » (`session_closed`).
3. Onglets « Historique » et « Scannés / non scannés » : `DataTable` + `refetchInterval: 5000`.

**Lire et envoyer** : ne mettez pas la caméra en pause pendant la requête. `QrScanner` ne relit pas un badge tenu devant lui ; gardez seulement la réponse la plus récente.

```tsx
const [result, setResult] = useState<ScanResultDto | null>(null);
const latest = useRef(0);

async function handleScan(token: string) {
  const id = ++latest.current;
  try {
    const next = await api.post<ScanResultDto>(`/api/scan-sessions/${sessionId}/scans`, { token });
    if (id !== latest.current) return; // un badge plus récent est en cours
    setResult(next);
    navigator.vibrate?.(next.status === "valid" ? 100 : [100, 100, 100]);
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
  }
}

<QrScanner onScan={handleScan} />;
<div aria-live="assertive">{/* result.status, result.participant, result.scan */}</div>;
```

**Pièges**

- N'affichez **jamais** le texte du QR (le token).
- Après une erreur réseau, l'agent retire le badge 3 s puis le représente.
- Sur un téléphone, la caméra exige HTTPS : tunnel `cloudflared` (voir le README).

**Terminé quand** : un badge donne vert puis orange ; une session fermée donne rouge ; testé **sur un vrai téléphone**. Pour avoir un QR : en admin, ouvrez `/api/participants/<id>/qr?size=512`.

---

## F4 : QR & badges (`feat/badges-ui`)

**But** : télécharger les QR, mettre un fond de badge, placer les éléments, imprimer les badges.

**Fichiers** : `features/badges/components/badges-view.tsx` (et par exemple `layout-editor.tsx`).

**API** : `GET /api/events/:id` (`badgeBackgroundUrl`) ; `GET …/participants` ; `GET /api/events/:id/qr` (ZIP) ; `GET /api/participants/:id/qr` ; `PUT` / `DELETE …/badge-background` ; `GET` / `PUT` / `DELETE …/badge-layout` ; `GET /api/participants/:id/badge` ; `POST /api/events/:id/badges`.

**Indispensable, dans cet ordre**

1. « Tous les badges (PDF) » (`postForFile`) et « Tous les QR (ZIP) » (lien).
2. Fond : envoi (PNG ou JPEG, 5 Mo max, `api.upload(…, { method: "PUT" })`), suppression.
3. Participants (avec recherche) : liens « QR » (`?download=true`) et « Badge » (nouvel onglet).
4. Mise en page : un aperçu où l'on **glisse** le QR et les textes (poignée du QR : sa taille ; poignée d'un texte : sa largeur ; flèches du clavier pour affiner), et des **champs numériques** pour les valeurs exactes. QR : `x`, `y`, `size`. Chaque texte : visible, `x`, `y`, `width`, taille, couleur, alignement, gras. « Enregistrer » envoie l'objet complet (`PUT`) ; « Revenir au défaut » (`DELETE`). Le glisser-déposer est dans `badge-drag-layer.tsx`.

**Si le temps le permet** : options des QR (la taille 256 px par défaut suffit).

**Champs numériques** : n'utilisez pas `TextField`, qui envoie du texte.

```tsx
const form = useZodForm(badgeLayoutSchema, { defaultValues: layout });
<Input type="number" {...form.register("qr.x", { valueAsNumber: true })} />;
{
  form.formState.errors.qr?.x && (
    <p className="text-destructive text-sm">{form.formState.errors.qr.x.message}</p>
  );
}
```

**Aperçu** (toutes les positions sont en % de la page)

```tsx
const previewWidth = 280;
const k = previewWidth / BADGE_PAGE.widthPt; // pt → px

<div
  className="relative border bg-cover"
  style={{
    width: previewWidth,
    aspectRatio: "105 / 148",
    backgroundImage: backgroundUrl ? `url(${backgroundUrl})` : undefined,
  }}
>
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img
    src={`/api/participants/${sample.id}/qr`}
    alt=""
    style={{
      position: "absolute",
      left: `${layout.qr.x}%`,
      top: `${layout.qr.y}%`,
      width: `${layout.qr.size}%`,
    }}
  />
  <p
    style={{
      position: "absolute",
      left: `${t.x}%`,
      top: `${t.y}%`,
      width: `${t.width}%`,
      fontSize: t.fontSize * k,
      color: `#${t.color}`,
      textAlign: t.align,
      fontWeight: t.bold ? 700 : 400,
      lineHeight: 1,
      whiteSpace: "nowrap",
      overflow: "hidden",
    }}
  >
    {sample.firstName} {sample.lastName}
  </p>
</div>;
```

**Pièges**

- `<input type="color">` donne `#rrggbb` ; l'API veut la couleur **sans** `#`.
- Plus de 500 participants : envoyez des paquets (`participantIds`, par 200).
- L'envoi du fond a besoin du token Vercel Blob (demandez-le) ; sans lui, erreur 500 en local.
- Les noms en arabe sortent en « ? » sur le PDF (limite connue).

**Terminé quand** : le QR du PDF se scanne avec la page Scan et les positions du PDF correspondent à l'aperçu.

---

## F3 : Comptes (`feat/users-ui`)

**But** : créer les comptes des agents de scan, changer un mot de passe, supprimer un compte.

**Fichiers** : `features/users/components/users-view.tsx`.

**API** : `GET` / `POST /api/users` ; `PATCH` / `DELETE /api/users/:id` ; `api.get<SessionUserDto>("/api/auth/me")` (mon compte).

**Indispensable**

1. Tableau : nom, identifiant, rôle (`ROLE_LABELS` de `@/lib/permissions`).
2. Ajouter (`createUserSchema`), réinitialiser un mot de passe (`createUserSchema.pick({ password: true })`), supprimer avec confirmation.

**Si le temps le permet** : changer le rôle, filtrer par rôle.

**Pièges** : ne mettez pas de champ email (facultatif, et `""` serait refusé) ; cachez « Supprimer » sur votre propre compte (l'API le refuse aussi, avec un 409).

**Terminé quand** : un agent créé ici peut se connecter et ne voit que « Scan ».

---

## F6 : Tableau de bord (`feat/dashboard-ui`)

**But** : voir les chiffres en direct.

**Fichiers** : `features/dashboard/components/dashboard-view.tsx`.

**API** : `GET /api/stats/overview` ; `GET /api/events/:id/stats`.

**Indispensable** : trois cartes (événements, participants, scans) ; un tableau des événements (date, inscrits, scannés, taux avec une barre) avec un lien vers chacun ; rechargé toutes les 10 s.

**Pièges** : `rate` va de 0 à 1 (`formatPercent`) ; la barre : `<div style={{ width: `${rate * 100}%` }} />` ; l'API classe du plus ancien au plus récent ; pas de bibliothèque de graphiques.

**Terminé quand** : un scan fait sur `/scan` apparaît en moins de 10 s.
