// Squelette affiché pendant le chargement d'une page du tableau de bord.
export default function DashboardLoading() {
  return (
    <div className="animate-pulse" role="status" aria-label="Chargement de la page">
      <div className="flex h-14 items-center border-b border-slate-200 bg-white/80 px-4 sm:h-16 sm:px-8">
        <div className="ml-10 h-5 w-40 rounded bg-slate-200 lg:ml-0" />
      </div>
      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-10 rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
