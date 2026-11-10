# ADR 0001 — Organisation du projet

**Date :** 2026-11-10 · **Statut :** proposé

## Contexte
Le code était découpé par couche technique (`components/`, `hooks/`, `services/`, `types/`, `lib/validations`, `lib/mappers`) : un module comme l'agenda était dispersé dans six dossiers. La racine contenait 17 documents, dont plusieurs rapports d'installation obsolètes, et le schéma SQL était numéroté à la main dans `database/schema/`.

## Décision
- **Code par module** dans `src/features/<module>/` (`agenda`, `patients`, `seances`, `odontogram`, `queue`, `users`), avec des sous-dossiers `components/ hooks/ services/ schemas/ types/ mappers/`. `src/app/` ne garde que le routage ; le code générique reste dans `components/ui`, `hooks` et `lib`.
- **Base de données** au format CLI Supabase : `supabase/migrations/` horodatées, `supabase/seed.sql`, anciens scripts dans `supabase/archive/`.
- **Documentation** dans `docs/` avec un index ; seuls `README.md`, `AGENTS.md` et `CLAUDE.md` restent à la racine.
- **Configuration Claude Code partagée** dans `.claude/` (settings, commandes, sous-agents).
- Le middleware s'appelle désormais `src/proxy.ts` (convention Next.js 16).

## Conséquences
- Un agent ou un développeur trouve tout un module dans un seul dossier.
- Les imports utilisent l'alias `@/features/...`.
- Avant le premier `supabase db push` sur une base existante, il faut marquer les migrations comme appliquées (`supabase migration repair`).
