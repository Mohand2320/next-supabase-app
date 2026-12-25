# Documentation DentiPro

| Dossier / fichier | Contenu |
|---|---|
| [architecture.md](architecture.md) | Vue d'ensemble de l'architecture |
| [setup/](setup/) | [Installation](setup/installation.md), [environnements DEV/PROD](setup/environnements.md), [maintenance](setup/maintenance.md), [référence rapide](setup/reference-rapide.md) |
| [metier/](metier/) | Règles métier : [patients](metier/regles-patient.md), [rôles](metier/roles.md), [contexte projet](metier/contexte-projet.md) |
| [specs/](specs/) | Spécifications : [module agenda](specs/module-agenda.md), [ajout d'acte + odontogramme](specs/ajout-acte-odontogramme.md) |
| [auth/](auth/README.md) | Authentification, RBAC, RLS, sessions, sécurité |
| [database/](database/) | [Triggers](database/triggers.md) et [tests des triggers](database/tests-triggers.md). Le schéma lui-même est dans [`supabase/`](../supabase/README.md) |
| [diagrams/](diagrams/) | Diagrammes Mermaid (workflow RDV) |
| [qa/](qa/) | Rapports de QA datés |
| [adr/](adr/) | Décisions d'architecture |
| [archive/](archive/) | Anciens rapports d'installation (juin 2026), conservés pour l'historique — non maintenus |

Pour les agents IA, le point d'entrée est [`AGENTS.md`](../AGENTS.md) à la racine.

> Certains documents (setup, database) datent de juin 2026 et citent d'anciens fichiers SQL (`create_tables.sql`…), aujourd'hui dans `supabase/archive/legacy_sql/`. Le code et `supabase/migrations/` font foi.
