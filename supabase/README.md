# Base de données — Cabinet dentaire (Supabase)

Ce dossier suit la structure attendue par la CLI Supabase.

## Structure

```
supabase/
├── migrations/            # schéma, une migration horodatée par fichier
├── seed.sql               # données initiales (catalogue des actes)
└── archive/legacy_sql/    # anciens scripts, conservés pour l'historique — ne pas exécuter
```

Les migrations s'exécutent dans l'ordre de leur horodatage (`AAAAMMJJHHMMSS_nom.sql`) :

| Migration | Contenu |
|---|---|
| `…01_extensions` | Extensions PostgreSQL (`uuid-ossp`, `pgcrypto`, `pg_trgm`) |
| `…02_enums` | Types énumérés métier |
| `…03_tables` | Tables et clés étrangères |
| `…04_indexes` | Index |
| `…05_functions` | Fonctions utilitaires, helpers RLS, fonctions métier |
| `…06_triggers` | Déclencheurs (ex. mise à jour de `updated_at`) |
| `…07_views` | Vues SQL |
| `…08_rls_policies` | Règles RLS |
| `…09_module_feuille_soins` | RPC `enregistrer_feuille_de_soins` |
| `…10_couleur_catalogue_actes` | Couleur du catalogue des actes |
| `…11_corrections_metier` | Corrections métier |
| `…12_idx_rdv_date_dentiste` | Index RDV par date et dentiste |
| `…13_file_attente` | Module file d'attente |
| `…14_remove_from_queue` | Suppression atomique de la file d'attente |

Les horodatages reprennent la date d'ajout de chaque fichier dans Git ; les deux derniers chiffres gardent l'ancien numéro (`01` à `14`).

## Ajouter une migration

Créer un nouveau fichier dans `migrations/` avec un horodatage postérieur au dernier, par exemple avec `supabase migration new <nom>`. Ne jamais modifier une migration déjà appliquée.

## ⚠️ Avant d'utiliser `supabase db push`

Ces migrations ont déjà été appliquées à la main (SQL Editor) sur DEV et PROD. Avant le premier `supabase db push` sur une base existante, il faut lier le projet et marquer ces migrations comme appliquées, sinon la CLI tentera de les rejouer :

```bash
supabase init            # crée supabase/config.toml (non encore présent)
supabase link --project-ref <ref>
supabase migration repair --status applied 20260711000001 20260711000002 ...
```

Sur une base neuve, on peut exécuter les migrations puis `seed.sql` dans l'ordre.

## Sécurité et administration (RLS)

- Les utilisateurs s'authentifient via Supabase Auth (table `auth.users`).
- Une entrée correspondante est gérée dans la table métier `user_profiles`.
- Un utilisateur a le `role` `'dentiste'` ou `'assistant'`.
- Les droits administrateurs passent par la colonne booléenne `is_admin`.
- Toutes les politiques RLS intègrent `current_user_is_admin()` pour que les administrateurs accèdent aux ressources indépendamment de leur rôle clinique.
