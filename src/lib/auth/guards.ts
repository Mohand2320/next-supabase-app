import { unstable_rethrow } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createClientServer } from '@/lib/supabase/server';
import type { UserProfile } from '@/features/users/types/user';
import { can, isRole, type Capability } from './permissions';

export type GuardResult =
  | { isAuthorized: true; user: User; profile: UserProfile; error: null; status: 200 }
  | { isAuthorized: false; user: User | null; profile: UserProfile | null; error: string; status: 401 | 403 | 500 };

/**
 * Vérifie que l'utilisateur courant est un membre actif du cabinet
 * (dentiste ou assistant). À appeler dans chaque Route Handler / Server Action.
 */
export async function requireStaff(): Promise<GuardResult> {
  try {
    const supabase = await createClientServer();

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return { isAuthorized: false, user: null, profile: null, error: 'Non authentifié', status: 401 };
    }

    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single<UserProfile>();

    if (profileError || !profile || !isRole(profile.role)) {
      return { isAuthorized: false, user, profile: null, error: 'Profil introuvable', status: 403 };
    }

    if (!profile.is_active) {
      return { isAuthorized: false, user, profile, error: 'Compte désactivé', status: 403 };
    }

    return { isAuthorized: true, user, profile, error: null, status: 200 };
  } catch (err) {
    // Laisser passer les signaux internes de Next.js (rendu dynamique, redirect…)
    unstable_rethrow(err);
    console.error('[requireStaff] Erreur:', err);
    return { isAuthorized: false, user: null, profile: null, error: 'Erreur serveur', status: 500 };
  }
}

/**
 * Comme requireStaff, et vérifie en plus une capacité réservée
 * (ex. 'finance.read', 'users.manage' — réservées au dentiste).
 */
export async function requireCapability(capability: Capability): Promise<GuardResult> {
  const guard = await requireStaff();
  if (!guard.isAuthorized) return guard;

  if (!can(guard.profile.role, capability)) {
    return { isAuthorized: false, user: guard.user, profile: guard.profile, error: 'Accès non autorisé pour ce rôle', status: 403 };
  }
  return guard;
}
