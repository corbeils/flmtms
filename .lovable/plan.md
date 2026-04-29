# Plan : Section Customs Tariff

Créer une nouvelle section accessible aux utilisateurs **FIVES** (lecture) et **admins** (lecture + édition), avec un tableau de codes douaniers.

## 1. Base de données

Nouvelle table `customs_tariffs` :
- `id` (uuid, PK)
- `code` (text, requis) — code interne / référence
- `description` (text, requis)
- `hs_usa` (text, nullable)
- `hs_canada` (text, nullable)
- `hs_international` (text, nullable)
- `created_by` (uuid)
- `created_at`, `updated_at` (timestamptz)

**RLS** :
- SELECT : admins + utilisateurs avec rôle `fives`
- INSERT / UPDATE / DELETE : admins uniquement

Trigger `update_updated_at_column` sur UPDATE.

## 2. Navigation

Ajouter un lien sidebar (et bottom mobile si pertinent) **Customs Tariff** dans `src/routes/__root.tsx`, visible si `isAdmin || isFives`. Icône `FileSpreadsheet` (lucide).

## 3. Route et UI

Nouveau fichier `src/routes/customs-tariff.tsx` :
- Tableau (composant `Table` shadcn) avec colonnes : **Code**, **Description**, **HS USA**, **HS Canada**, **HS International**, et une colonne actions (admin uniquement).
- Champ de recherche (filtre côté client sur code / description / HS).
- Pour les **admins** :
  - Bouton **Add row** ouvrant un dialog (Code, Description, 3 HS).
  - Édition inline ou via dialog Edit par ligne.
  - Bouton **Delete** par ligne avec `AlertDialog` de confirmation.
- Pour les **fives** : tableau en lecture seule.
- Toasts (`sonner`) pour les retours succès/erreur.
- Empty state quand la table est vide.

## 4. Détails techniques

- Utilisation du client `@/integrations/supabase/client` (RLS appliqué).
- Hooks `useIsAdmin` / `useUserRoles` pour gérer la visibilité.
- Garde de route : redirection vers `/` si l'utilisateur n'est ni admin ni fives.
- Tri par `code` ascendant par défaut.
- Validation : `code` et `description` obligatoires côté UI avant insert/update.

## Fichiers

- **Créé** : `supabase/migrations/<timestamp>_customs_tariffs.sql`
- **Créé** : `src/routes/customs-tariff.tsx`
- **Édité** : `src/routes/__root.tsx` (ajout du lien sidebar)
