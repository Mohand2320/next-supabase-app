'use server';

import { supabaseAdmin } from '@/lib/supabase/admin';
import { requireCapability } from '@/lib/auth/guards';
import { isRole } from '@/lib/auth/permissions';
import { revalidatePath } from 'next/cache';

export interface AdminUserListItem {
  id: string;
  email: string;
  nom: string | null;
  prenom: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
  specialite: string | null;
  login: string | null;
}

// Vérification de sécurité (Server side) : gestion des comptes réservée au dentiste
async function requireUserManager() {
  const guard = await requireCapability('users.manage');
  if (!guard.isAuthorized) {
    throw new Error('Non autorisé. Seul le dentiste peut gérer les utilisateurs.');
  }
  return guard.user;
}

const MIN_PASSWORD_LENGTH = 8;

// Traduit les erreurs attendues de Supabase ; le reste garde son message d'origine
function toUserMessage(err: { code?: string; message?: string } | null, fallback: string): string {
  if (err?.code === '23505') return 'Cet identifiant est déjà utilisé par un autre assistant. Choisissez-en un autre.';
  if (err?.code === 'email_exists') return 'Un utilisateur avec cet email existe déjà.';
  return err?.message || fallback;
}

export async function getUsersList(): Promise<{ data: AdminUserListItem[] | null, error: string | null }> {
  try {
    await requireUserManager();

    // 1. Récupérer tous les profils (sans RLS via supabaseAdmin)
    const { data: profiles, error: profilesError } = await supabaseAdmin
      .from('user_profiles')
      .select('user_id, role, is_active, created_at, dentiste_id, assistant_id');

    if (profilesError) throw profilesError;

    // 2. Récupérer les emails et métadonnées depuis auth.admin.listUsers()
    // Attention: pagination max 50 par defaut, suffisant pour ~15 utilisateurs.
    const { data: { users }, error: authError } = await supabaseAdmin.auth.admin.listUsers({ perPage: 100 });
    
    if (authError) throw authError;

    // 3. Récupérer les noms depuis dentistes et assistants
    const { data: dentistes, error: dentistesError } = await supabaseAdmin.from('dentistes').select('id, nom, prenom, specialite');
    if (dentistesError) throw dentistesError;
    const { data: assistants, error: assistantsError } = await supabaseAdmin.from('assistants').select('id, nom, prenom, login');
    if (assistantsError) throw assistantsError;

    // 4. Fusionner les données
    const list: AdminUserListItem[] = (profiles || []).map(p => {
      const authUser = users.find(u => u.id === p.user_id);
      
      let nom = authUser?.user_metadata?.nom || null;
      let prenom = authUser?.user_metadata?.prenom || null;
      let specialite = null;
      let login = null;

      if (p.role === 'dentiste' && p.dentiste_id) {
        const d = dentistes?.find(x => x.id === p.dentiste_id);
        if (d) { nom = d.nom; prenom = d.prenom; specialite = d.specialite; }
      } else if (p.role === 'assistant' && p.assistant_id) {
        const a = assistants?.find(x => x.id === p.assistant_id);
        if (a) { nom = a.nom; prenom = a.prenom; login = a.login; }
      }

      return {
        id: p.user_id,
        email: authUser?.email || 'Email inconnu',
        nom,
        prenom,
        role: p.role,
        is_active: p.is_active,
        created_at: p.created_at,
        specialite,
        login
      };
    });

    // Trier par date de création (plus récent d'abord)
    list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return { data: list, error: null };
  } catch (err: any) {
    console.error('[admin.service] getUsersList error:', err);
    return { data: null, error: err.message || 'Erreur lors de la récupération des utilisateurs' };
  }
}

export async function toggleUserStatus(userId: string, currentStatus: boolean): Promise<{ success: boolean, error: string | null }> {
  try {
    const currentUser = await requireUserManager();
    if (userId === currentUser.id) {
      throw new Error('Vous ne pouvez pas désactiver votre propre compte.');
    }

    const newStatus = !currentStatus;
    const { error } = await supabaseAdmin
      .from('user_profiles')
      .update({ is_active: newStatus })
      .eq('user_id', userId);

    if (error) throw error;

    revalidatePath('/dashboard/utilisateurs');
    return { success: true, error: null };
  } catch (err: any) {
    console.error('[admin.service] toggleUserStatus error:', err);
    return { success: false, error: err.message || 'Erreur lors de la modification du statut' };
  }
}

export async function inviteUser(email: string, nom: string, prenom: string, role: 'dentiste' | 'assistant', specialiteOrLogin: string, password: string): Promise<{ success: boolean, error: string | null }> {
  try {
    await requireUserManager();

    if (!password || password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`);
    }
    if (!isRole(role)) throw new Error('Rôle invalide.');

    email = email.trim().toLowerCase();
    nom = nom.trim();
    prenom = prenom.trim();
    if (!email || !nom || !prenom) throw new Error("Le nom, le prénom et l'email sont obligatoires.");

    // 1. Créer l'utilisateur avec le mot de passe saisi (évite la limite d'emails de Supabase)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Confirme directement l'email pour qu'ils puissent se connecter
      user_metadata: { nom, prenom }
    });

    if (authError) throw authError;
    if (!authData.user) throw new Error("Erreur de création d'utilisateur");

    let dentisteId = null;
    let assistantId = null;

    if (role === 'dentiste') {
      const { data: dData, error: dError } = await supabaseAdmin.from('dentistes').insert({
        nom,
        prenom,
        specialite: specialiteOrLogin.trim() || null,
        numero_rpps: null
      }).select('id').single();

      if (dError) {
        await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
        throw dError;
      }
      dentisteId = dData.id;
    } else {
      const { data: aData, error: aError } = await supabaseAdmin.from('assistants').insert({
        nom,
        prenom,
        // login est UNIQUE NOT NULL : un identifiant vide bloquerait l'assistant suivant
        login: specialiteOrLogin.trim() || email
      }).select('id').single();

      if (aError) {
        await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
        throw aError;
      }
      assistantId = aData.id;
    }

    const { error: profileError } = await supabaseAdmin.from('user_profiles').insert({
      user_id: authData.user.id,
      role: role,
      dentiste_id: dentisteId,
      assistant_id: assistantId,
      is_active: true
    });

    if (profileError) {
      // Rollback complet : compte de connexion + fiche métier
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      if (dentisteId) await supabaseAdmin.from('dentistes').delete().eq('id', dentisteId);
      if (assistantId) await supabaseAdmin.from('assistants').delete().eq('id', assistantId);
      throw profileError;
    }

    revalidatePath('/dashboard/utilisateurs');
    return { success: true, error: null };
  } catch (err: any) {
    console.error('[admin.service] inviteUser error:', err);
    return { success: false, error: toUserMessage(err, 'Erreur lors de l\'invitation') };
  }
}

export async function updateUser(
  userId: string,
  nom: string,
  prenom: string,
  specialiteOrLogin: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    await requireUserManager();

    nom = nom.trim();
    prenom = prenom.trim();
    if (!nom || !prenom) throw new Error('Le nom et le prénom sont obligatoires.');

    // 1. Récupérer le profil actuel
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('user_profiles')
      .select('role, dentiste_id, assistant_id')
      .eq('user_id', userId)
      .single();

    if (profileError || !profile) throw new Error("Profil introuvable");

    // 2. Mettre à jour la table métier (source de l'affichage) en premier :
    //    en cas de refus, rien n'est modifié à moitié
    if (profile.role === 'dentiste' && profile.dentiste_id) {
      const { error } = await supabaseAdmin
        .from('dentistes')
        .update({ nom, prenom, specialite: specialiteOrLogin.trim() || null })
        .eq('id', profile.dentiste_id);
      if (error) throw error;
    } else if (profile.role === 'assistant' && profile.assistant_id) {
      // Identifiant vide : l'actuel est conservé (colonne UNIQUE NOT NULL)
      const login = specialiteOrLogin.trim();
      const { error } = await supabaseAdmin
        .from('assistants')
        .update({ nom, prenom, ...(login && { login }) })
        .eq('id', profile.assistant_id);
      if (error) throw error;
    } else {
      throw new Error("Ce compte n'est relié à aucune fiche dentiste ou assistant.");
    }

    // 3. Copie du nom dans les métadonnées du compte
    const { error: metaError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      user_metadata: { nom, prenom }
    });
    if (metaError) throw metaError;

    revalidatePath('/dashboard/utilisateurs');
    return { success: true, error: null };
  } catch (err: any) {
    console.error('[admin.service] updateUser error:', err);
    return { success: false, error: toUserMessage(err, "Erreur lors de la modification de l'utilisateur") };
  }
}

export async function deleteUser(userId: string): Promise<{ success: boolean; error: string | null }> {
  try {
    const currentUser = await requireUserManager();
    if (userId === currentUser.id) {
      throw new Error('Vous ne pouvez pas supprimer votre propre compte.');
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('user_profiles')
      .select('assistant_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (profileError) throw profileError;

    // La suppression dans auth.users entraîne la suppression en cascade dans user_profiles
    // L'enregistrement dentiste ou assistant est conservé pour l'historique (ON DELETE SET NULL)
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    
    if (error) throw error;

    // La fiche conservée garde son identifiant UNIQUE : le libérer pour pouvoir recréer le compte
    if (profile?.assistant_id) {
      const { error: loginError } = await supabaseAdmin
        .from('assistants')
        .update({ login: `supprime-${profile.assistant_id}` })
        .eq('id', profile.assistant_id);
      if (loginError) console.error('[admin.service] deleteUser, identifiant non libéré:', loginError);
    }

    revalidatePath('/dashboard/utilisateurs');
    return { success: true, error: null };
  } catch (err: any) {
    console.error('[admin.service] deleteUser error:', err);
    return { success: false, error: err.message || "Erreur lors de la suppression de l'utilisateur" };
  }
}
