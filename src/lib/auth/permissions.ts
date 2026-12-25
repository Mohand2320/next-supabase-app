// Contrôle d'accès — cabinet unique (1 dentiste + assistantes).
// Source de vérité côté application ; la base applique la même règle via RLS
// (supabase/migrations/*_controle_acces_cabinet.sql).
//
//   dentiste  : accès à tout
//   assistant : accès à tout SAUF gestion des utilisateurs et finances

export type Role = 'dentiste' | 'assistant';

export type Capability = 'users.manage' | 'finance.read';

const CAPABILITIES: Record<Role, readonly Capability[]> = {
  dentiste: ['users.manage', 'finance.read'],
  assistant: [],
};

export function isRole(value: unknown): value is Role {
  return value === 'dentiste' || value === 'assistant';
}

export function can(role: string | null | undefined, capability: Capability): boolean {
  if (!isRole(role)) return false;
  return CAPABILITIES[role].includes(capability);
}
