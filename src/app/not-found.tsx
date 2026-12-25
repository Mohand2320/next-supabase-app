import Link from 'next/link';
import { buttonClasses } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <p className="text-6xl font-black text-blue-600">404</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Page introuvable</h1>
        <p className="text-slate-500">La page que vous cherchez n&apos;existe pas ou a été déplacée.</p>
        <div className="pt-4">
          <Link href="/dashboard" className={buttonClasses('primary')}>
            Retour au tableau de bord
          </Link>
        </div>
      </div>
    </div>
  );
}
