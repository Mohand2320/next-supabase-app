import type { ReactNode } from 'react';
import { getCurrentUserProfile } from '@/features/users/services/user.service';
import { createClientServer } from '@/lib/supabase/server';
import { DashboardShell, type ShellUser } from '@/components/layout/dashboard-shell';

// Toutes les pages dépendent de l'utilisateur connecté (cookies) : jamais de prérendu.
export const dynamic = 'force-dynamic';

// Le profil est lu côté serveur : le menu s'affiche directement avec le bon nom
// et les bons onglets, sans « Chargement... » ni apparition retardée.
async function loadShellUser(): Promise<ShellUser> {
  const { data } = await getCurrentUserProfile();
  if (data) {
    return {
      name: `${data.data.prenom} ${data.data.nom}`.trim() || data.email,
      roleLabel: data.role === 'dentiste' ? 'Chirurgien-dentiste' : 'Assistant(e)',
      role: data.role,
    };
  }
  const supabase = await createClientServer();
  const { data: { user } } = await supabase.auth.getUser();
  return { name: user?.email ?? 'Non connecté', roleLabel: user ? 'Profil à configurer' : '', role: null };
}

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await loadShellUser();
  return <DashboardShell user={user}>{children}</DashboardShell>;
}
