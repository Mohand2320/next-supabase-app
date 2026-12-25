'use client';

import { useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard, Users, Calendar, CalendarCheck, Wallet,
  Menu, X, Shield, ListOrdered, LogOut, type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

import { createClientBrowser } from '@/lib/supabase/client';
import { can, type Capability, type Role } from '@/lib/auth/permissions';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';

export interface ShellUser {
  name: string;
  roleLabel: string;
  role: Role | null;
}

const NAV_ITEMS: { href: string; icon: LucideIcon; label: string; capability?: Capability }[] = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Tableau de bord' },
  { href: '/dashboard/file-attente', icon: ListOrdered, label: 'File d\'attente' },
  { href: '/dashboard/patients', icon: Users, label: 'Patients' },
  { href: '/dashboard/agenda', icon: Calendar, label: 'Agenda' },
  { href: '/dashboard/rendez-vous', icon: CalendarCheck, label: 'Rendez-vous' },
  { href: '/dashboard/finances', icon: Wallet, label: 'Finances', capability: 'finance.read' },
  { href: '/dashboard/utilisateurs', icon: Shield, label: 'Utilisateurs', capability: 'users.manage' },
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

function Logo() {
  return (
    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-200">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
        <path d="M12 2C7.46 2 4 5.5 4 10.5c0 3.2 1.8 6.5 3.5 8.5 1 1.2 2.5 2.8 4.5 2.8s3.5-1.6 4.5-2.8c1.7-2 3.5-5.3 3.5-8.5C20 5.5 16.54 2 12 2Z" />
        <path d="M9 6.5c1.2.8 3.5.8 6 0" />
      </svg>
    </div>
  );
}

function SidebarContent({ user, pathname, onNavigate }: { user: ShellUser; pathname: string; onNavigate: () => void }) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [loggingOut, setLoggingOut] = useState(false);

  const isActive = (href: string) => (href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(href));

  const handleLogout = async () => {
    const ok = await confirm({ title: 'Se déconnecter ?', confirmLabel: 'Se déconnecter' });
    if (!ok) return;
    setLoggingOut(true);
    const { error } = await createClientBrowser().auth.signOut();
    if (error) {
      setLoggingOut(false);
      toast.error('La déconnexion a échoué. Vérifiez votre connexion et réessayez.');
      return;
    }
    router.replace('/login');
    router.refresh();
  };

  return (
    <>
      <div className="flex items-center gap-3 p-6">
        <Logo />
        <div>
          <p className="text-base font-bold leading-tight text-slate-900">DentiPro</p>
          <p className="text-xs text-slate-500">Gestion du cabinet</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-4" aria-label="Navigation principale">
        {NAV_ITEMS.filter((item) => !item.capability || can(user.role, item.capability)).map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                active ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex items-center gap-1 border-t border-slate-100 p-4">
        <Link
          href="/dashboard/profile"
          onClick={onNavigate}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 transition-colors hover:bg-slate-50"
          title="Mon profil"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
            {initials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.roleLabel}</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="shrink-0 rounded-lg p-2.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          aria-label="Se déconnecter"
          title="Se déconnecter"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </div>
    </>
  );
}

export function DashboardShell({ user, children }: { user: ShellUser; children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const close = () => setSidebarOpen(false);

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <SidebarContent user={user} pathname={pathname} onNavigate={close} />
      </aside>

      <button
        onClick={() => setSidebarOpen(true)}
        className="fixed left-4 top-3.5 z-50 rounded-lg border border-slate-200 bg-white p-2 text-slate-600 shadow-sm transition-colors hover:bg-slate-50 lg:hidden"
        aria-label="Ouvrir le menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={close}
              className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25, stiffness: 250 }}
              className="fixed bottom-0 left-0 top-0 z-50 flex w-72 flex-col bg-white shadow-2xl lg:hidden"
            >
              <button
                onClick={close}
                className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                aria-label="Fermer le menu"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarContent user={user} pathname={pathname} onNavigate={close} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
