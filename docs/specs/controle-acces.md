# Contrôle d'accès — cabinet unique

**Date :** 2026-11-11 · **Statut :** implémenté sur `feat/controle-acces`, à valider

## Contexte
L'application sert **un seul cabinet** : un dentiste et deux assistantes. Le multi-cabinet n'est pas prévu.

## Règles
| | Dentiste | Assistante |
|---|---|---|
| Patients, agenda, RDV, file d'attente, séances, odontogramme (lecture, création, modification, suppression) | ✅ | ✅ |
| Voir et saisir les prix des séances | ✅ | ✅ |
| Tableau de bord **Finances** | ✅ | ❌ |
| **Gestion des utilisateurs** (créer, modifier, désactiver, supprimer des comptes) | ✅ | ❌ |
| Modifier sa propre fiche (page Profil) | ✅ | ✅ |

- Un compte désactivé n'a accès à rien, y compris en appelant Supabase directement.
- Un visiteur non connecté n'a accès à rien.
- Le dentiste ne peut ni désactiver ni supprimer son propre compte, pour ne pas se retrouver sans gestionnaire.
- Un patient qui a des séances ne peut pas être supprimé (contrainte `ON DELETE RESTRICT` de la base) : l'API répond 409.
- Une séance saisie par une assistante est attribuée au dentiste du cabinet.

## Mise en œuvre
| Couche | Où |
|---|---|
| Règle | `src/lib/auth/permissions.ts` — `can(role, 'users.manage' \| 'finance.read')` |
| API | `src/lib/auth/guards.ts` — `requireStaff()` sur toutes les routes, `requireCapability('finance.read')` sur `/api/finance/*` |
| Pages | `dashboard/finances/layout.tsx`, `dashboard/utilisateurs/layout.tsx` (redirection serveur) et filtrage du menu |
| Server Actions | `admin.service.ts` — `requireCapability('users.manage')` |
| Base | `supabase/migrations/20261111000015_controle_acces_cabinet.sql` — RLS fondée sur `is_active_staff()` et `is_dentiste()` |

Les finances ne sont pas une table mais un agrégat de `seances.prix`, que les assistantes voient à la saisie. Seul le **tableau de bord** est donc protégé, côté application.

## Hors périmètre (à décider)
- Transitions de statut de la file d'attente : l'interface permet aujourd'hui de choisir librement le statut (corrections d'erreur de clic). Aucune règle n'est imposée tant qu'elle n'est pas définie.
