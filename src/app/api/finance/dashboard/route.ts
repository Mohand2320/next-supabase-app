import { NextResponse } from 'next/server';
import { createClientServer } from '@/lib/supabase/server';
import { requireCapability } from '@/lib/auth/guards';
import { cabinetYearMonth, monthKey, monthStartIso } from '@/lib/timezone';

const PAGE_SIZE = 1000;

/**
 * Lit toutes les lignes, page par page. Supabase plafonne une requête à
 * 1000 lignes sans erreur : sans pagination, les totaux seraient faux.
 */
async function fetchAll<T>(
  query: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await query(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

export async function GET(request: Request) {
  try {
    // Réservé au dentiste
    const supabase = await createClientServer();
    const { isAuthorized, error: authError, status: authStatus } = await requireCapability('finance.read');
    if (!isAuthorized) {
      return NextResponse.json({ error: authError || 'Accès refusé' }, { status: authStatus });
    }

    const current = cabinetYearMonth(new Date());
    const currentKey = monthKey(current);
    const monthStart = monthStartIso(currentKey);
    const nextMonthStart = monthStartIso(monthKey(current, 1));

    // 1. Séances des 6 derniers mois (mois en cours inclus)
    const seances = await fetchAll<{ prix: number | null; date_heure: string }>((from, to) =>
      supabase
        .from('seances')
        .select('id, prix, date_heure')
        .gte('date_heure', monthStartIso(monthKey(current, -5)))
        .lt('date_heure', nextMonthStart)
        .order('id')
        .range(from, to)
    );

    // Tendance : 6 mois initialisés à 0
    const months = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
    const trendMap = new Map<string, { name: string; total: number }>();
    for (let i = 5; i >= 0; i--) {
      const key = monthKey(current, -i);
      const [year, month] = key.split('-').map(Number);
      trendMap.set(key, { name: `${months[month - 1]} ${year}`, total: 0 });
    }

    // 2. Indicateurs du mois en cours (panier moyen sur les séances payantes)
    let nbSeances = 0;
    let nbSeancesPayantes = 0;
    for (const s of seances) {
      const key = monthKey(cabinetYearMonth(new Date(s.date_heure)));
      const prix = Number(s.prix || 0);
      const bucket = trendMap.get(key);
      if (bucket) bucket.total += prix;
      if (key === currentKey) {
        nbSeances++;
        if (prix > 0) nbSeancesPayantes++;
      }
    }
    const trend = Array.from(trendMap.values());
    const recettesMois = trendMap.get(currentKey)?.total ?? 0;
    const panierMoyen = nbSeancesPayantes > 0 ? recettesMois / nbSeancesPayantes : 0;

    // 3. Répartition par catégorie d'acte, sur le mois en cours
    type CategoryRow = {
      seance_actes: { prix_applique: number | null; quantite: number | null; actes_medicaux: { categorie: string } | { categorie: string }[] | null }[] | null;
    };
    const categoryData = await fetchAll<CategoryRow>((from, to) =>
      supabase
        .from('seances')
        .select('id, seance_actes ( prix_applique, quantite, actes_medicaux ( categorie ) )')
        .gte('date_heure', monthStart)
        .lt('date_heure', nextMonthStart)
        .order('id')
        .range(from, to)
    );

    const categoriesMap = new Map<string, number>();
    const ALL_CATEGORIES = ['CONSERVATEUR', 'ENDODONTIE', 'PROTHESE', 'PARODONTOLOGIE', 'CHIRURGIE', 'ESTHETIQUE', 'CONSULTATION', 'AUTRE'];
    ALL_CATEGORIES.forEach(cat => categoriesMap.set(cat, 0));

    for (const s of categoryData) {
      const actes = Array.isArray(s.seance_actes) ? s.seance_actes : [];
      for (const sa of actes) {
        const acteMed = Array.isArray(sa.actes_medicaux) ? sa.actes_medicaux[0] : sa.actes_medicaux;
        const cat = acteMed?.categorie || 'AUTRE';
        const ca = Number(sa.prix_applique || 0) * Number(sa.quantite || 1);
        categoriesMap.set(cat, (categoriesMap.get(cat) || 0) + ca);
      }
    }
    
    const repartition = Array.from(categoriesMap.entries()).map(([name, value]) => ({
      name,
      value
    })).sort((a, b) => b.value - a.value);

    return NextResponse.json({
      recettesMois,
      nbSeances,
      panierMoyen,
      trend,
      repartition
    });

  } catch (error: any) {
    console.error('[API_ERROR] GET /api/finance/dashboard:', error);
    return NextResponse.json({ error: 'Erreur interne du serveur' }, { status: 500 });
  }
}
