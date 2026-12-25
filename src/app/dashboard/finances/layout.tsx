import { redirect } from 'next/navigation';
import { requireCapability } from '@/lib/auth/guards';

export default async function FinancesLayout({ children }: { children: React.ReactNode }) {
  const guard = await requireCapability('finance.read');

  if (!guard.isAuthorized) {
    redirect('/dashboard');
  }

  return <>{children}</>;
}
