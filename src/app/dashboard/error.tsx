'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button, buttonClasses } from '@/components/ui/button';

// Affichée si une page du tableau de bord plante (souvent : réseau ou Supabase injoignable).
// Le menu latéral reste visible, l'utilisateur peut réessayer ou changer de page.
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[dashboard] Erreur de rendu :', error);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
          <AlertTriangle className="h-6 w-6 text-red-600" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Cette page n&apos;a pas pu s&apos;afficher</h1>
        <p className="mt-2 text-sm text-slate-500">
          Vérifiez votre connexion internet, puis réessayez. Si le problème continue, notez l&apos;heure et prévenez le responsable.
        </p>
        {error.digest && <p className="mt-3 font-mono text-xs text-slate-400">Réf. {error.digest}</p>}
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button onClick={reset}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Réessayer
          </Button>
          <Link href="/dashboard" className={buttonClasses('secondary')}>
            Retour au tableau de bord
          </Link>
        </div>
      </div>
    </div>
  );
}
