# Contexte de reprise — fichier temporaire

> À supprimer une fois le travail repris et la branche mergée.
> Dernière mise à jour : 2026-11-24.

## Branches
| Branche | Contenu | Poussée | Mergée |
|---|---|---|---|
| `chore/reorganisation-projet` | Réorganisation : `src/features/`, `docs/`, `supabase/migrations/`, `.claude/`, AGENTS.md réécrit | via `feat/controle-acces` | non |
| `feat/controle-acces` (part de la précédente) | Contrôle d'accès cabinet unique + corrections de bugs | oui | non |

`feat/controle-acces` contient les deux commits : en mergeant celle-ci, on merge aussi la réorganisation.

## Ce qui est fait

### 1. Réorganisation (commit `7f01ae8`)
- Code par module dans `src/features/<module>/` ; imports `@/features/...`.
- Docs rangées dans `docs/` (index `docs/README.md`), ADR `docs/adr/0001-organisation-du-projet.md`.
- SQL dans `supabase/migrations/` horodatées (01 → 14), `supabase/seed.sql`, ancien SQL dans `supabase/archive/`.
- `.claude/` : `settings.json`, commande `/export-ddl`, sous-agents `db-migration-reviewer` et `qa-tester`.
- `prod-keys-backup.txt`, `.idea/`, `test.js`, `test.css` retirés du suivi Git.

### 2. Contrôle d'accès (commit `41635f2`) — spec : `docs/specs/controle-acces.md`
Règle : **dentiste = accès à tout** ; **assistante = tout sauf gestion des utilisateurs et tableau de bord Finances** (elle voit et saisit les prix). Un seul cabinet.
- `src/lib/auth/permissions.ts` : `can(role, 'users.manage' | 'finance.read')`. Rôle `admin` et flag `is_admin` abandonnés.
- `src/lib/auth/guards.ts` : `requireStaff()` (connecté + profil + compte actif) sur les 15 routes API, `requireCapability()` pour Finances et la gestion des comptes.
- Menu filtré par `can()` ; `dashboard/finances/layout.tsx` et `dashboard/utilisateurs/layout.tsx` redirigent côté serveur.
- `admin.service.ts` : réservé au dentiste ; plus de mot de passe par défaut (8 caractères min.) ; le dentiste ne peut pas se désactiver/supprimer ; rollback complet si la création échoue.
- Bugs corrigés : séance créée sans dentiste à la clôture d'un RDV ; conversion RDV → séance sans plan B silencieux ; route `POST treatments` (table inexistante) et formulaire mort supprimés ; recherches protégées (`src/lib/supabase/filters.ts`) ; suppression d'un patient ayant des séances → 409 avec message clair.
- **Migration SQL** `supabase/migrations/20261111000015_controle_acces_cabinet.sql` : fonctions `is_active_staff()`, `is_dentiste()`, `cabinet_dentiste_id()` ; RLS réécrite sur 12 tables ; RLS activée sur `file_attente` ; vues en `security_invoker` ; fonctions métier corrigées ; `EXECUTE` retiré à `anon`. Transactionnelle, idempotente, vérifie les prérequis.

## Vérifications faites
- `npx tsc --noEmit` OK, `npm run build` OK, `npm run lint` : aucune nouvelle erreur (erreurs préexistantes : 110).
- Migrations 01 → 15 testées sur PostgreSQL embarqué (PGlite) avec rôles imitant Supabase : 21/21 contrôles d'accès OK (anon, assistante, dentiste, compte désactivé).

## Pas encore vérifié
- Rien testé dans le navigateur ni sur une vraie base Supabase (le `.env.local` local pointait sur la **PROD** ; il n'y a pas de `.env.development`).

## Reste à faire
1. **Changer les clés PROD** (service role + mot de passe BDD) dans Supabase : elles restent dans l'historique Git (commit `defff48`).
2. Créer une base Supabase **DEV** + `.env.development`, y passer les migrations 01 → 15, tester l'app avec un compte dentiste et un compte assistante.
3. Déployer en PROD, dans cet ordre :
   1. Sauvegarde de la base (Supabase → Backups, ou workflow `backup.yml`).
   2. Vérifier qu'il existe un dentiste actif : `SELECT role, is_active, dentiste_id IS NOT NULL FROM user_profiles;`
   3. SQL Editor : exécuter tout le fichier de la migration 15.
   4. Merger la branche → déploiement Vercel (aucune variable d'environnement ne change). **Base avant application.**
   5. Test : assistante sans menus Finances/Utilisateurs et capable de créer une séance ; dentiste avec les deux menus.
4. À décider : transitions autorisées des statuts de la file d'attente (aujourd'hui libres dans l'interface).
5. Plus tard : `supabase migration repair --status applied` (01 → 15) avant tout `supabase db push` (voir `supabase/README.md`).
6. Anomalies restantes (moins prioritaires) : agenda plafonné à 100 RDV par requête ; transition de statut RDV non atomique ; 69 `any` et hooks React signalés par le lint.

## Sur le nouveau PC
```bash
git clone https://github.com/Mohand2320/next-supabase-app.git
cd next-supabase-app
git switch feat/controle-acces
npm install
```
Puis recréer `.env.local` (ou `.env.development`) à partir de `.env.example` — les fichiers `.env*` ne sont pas versionnés. Optionnel : `codegraph init`.
