import { redirect } from 'next/navigation';
import { requireCapability } from '@/lib/auth/guards';

export default async function UtilisateursLayout({ children }: { children: React.ReactNode }) {
  const guard = await requireCapability('users.manage');

  if (!guard.isAuthorized) {
    redirect('/dashboard');
  }

  return <>{children}</>;
}
