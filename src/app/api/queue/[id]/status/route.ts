import { NextRequest, NextResponse } from 'next/server';
import { createClientServer } from '@/lib/supabase/server';
import { requireStaff } from '@/lib/auth/guards';
import { updateQueueStatusSchema } from '@/features/queue/schemas/queue';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaff();
  if (!guard.isAuthorized) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: 'ID manquant' }, { status: 400 });
    }

    const body = await req.json();
    const validatedData = updateQueueStatusSchema.parse(body);
    
    // L'annulation passe par DELETE, qui libère aussi la position dans la file
    if (validatedData.statut === 'ANNULE') {
      return NextResponse.json({ error: 'Utilisez « Retirer » pour enlever un patient de la file.' }, { status: 422 });
    }

    const supabase = await createClientServer();
    
    const { data, error } = await supabase
      .from('file_attente')
      .update({ statut: validatedData.statut })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('[PATCH /api/queue/[id]/status] Supabase error:', error);
      return NextResponse.json({ error: 'Erreur lors de la mise à jour du statut' }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (err: any) {
    console.error('[PATCH /api/queue/[id]/status] Erreur:', err);
    if (err.name === 'ZodError') {
      return NextResponse.json({ error: 'Données invalides', details: err.issues }, { status: 400 });
    }
    return NextResponse.json({ error: 'Erreur interne du serveur' }, { status: 500 });
  }
}
