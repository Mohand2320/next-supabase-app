import { NextResponse } from 'next/server';
import { createClientServer } from '@/lib/supabase/server';
import { requireStaff } from '@/lib/auth/guards';
import { patientSchema } from '@/features/patients/schemas/patient';
import { apiToDb, dbToApi, profileApiToDb } from '@/features/patients/mappers/patient';

/**
 * GET /api/patients/[id]
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const guard = await requireStaff();
    if (!guard.isAuthorized) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const supabase = await createClientServer();

    const { data: patientRaw, error: patientError } = await supabase
      .from('patients')
      .select('id, nom, prenom, date_naissance, sexe, adresse, telephone, email, num_assurance, groupe_sanguin, created_at, updated_at')
      .eq('id', id)
      .single();

    if (patientError) {
      if (patientError.code === 'PGRST116') {
        return NextResponse.json({ error: 'Patient non trouvé' }, { status: 404 });
      }
      throw patientError;
    }

    // fetch profile
    const { data: profile, error: profileError } = await supabase
      .from('profils_medicaux')
      .select('allergies, antecedents, diabete')
      .eq('patient_id', id)
      .maybeSingle();
    // Ne jamais afficher « Aucune allergie connue » parce que la lecture a échoué
    if (profileError) throw profileError;

    const patient = dbToApi(patientRaw);
    if (profile) {
      patient.allergies = (profile.allergies || []).join(', ');
      patient.medical_history = (profile.antecedents || []).join(', ');
      patient.has_diabetes = profile.diabete;
    }

    return NextResponse.json(patient);
  } catch (error: any) {
    console.error('[API_ERROR] GET /api/patients/[id]:', error);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}

/**
 * PUT /api/patients/[id]
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const guard = await requireStaff();
    if (!guard.isAuthorized) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const supabase = await createClientServer();

    const body = await request.json();
    const validation = patientSchema.partial().safeParse(body); // Partial for updates

    if (!validation.success) {
      return NextResponse.json({ 
        error: validation.error.issues[0]?.message ?? 'Données invalides',
        details: validation.error.flatten().fieldErrors 
      }, { status: 400 });
    }

    const dbPayload = apiToDb(validation.data);

    const { data, error } = await supabase
      .from('patients')
      .update(dbPayload)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    // update profile if applicable
    const profilePayload = profileApiToDb(validation.data);
    if (Object.keys(profilePayload).length > 0) {
      const { error: profileErr } = await supabase
        .from('profils_medicaux')
        .upsert({ patient_id: id, ...profilePayload }, { onConflict: 'patient_id' });
      if (profileErr) {
        console.error('[API_ERROR] PUT /api/patients/[id] profil médical:', profileErr);
        return NextResponse.json(
          { error: "L'identité a été enregistrée, mais pas les informations médicales (allergies, antécédents, diabète). Réessayez." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json(dbToApi(data));
  } catch (error: any) {
    console.error('[API_ERROR] PUT /api/patients/[id]:', error);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}

/**
 * DELETE /api/patients/[id]
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const guard = await requireStaff();
    if (!guard.isAuthorized) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const supabase = await createClientServer();

    const { data: deleted, error } = await supabase
      .from('patients')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) {
      // 23503 : le patient a des séances (historique médical conservé)
      if (error.code === '23503') {
        return NextResponse.json(
          { error: 'Ce patient a des séances enregistrées : suppression impossible.' },
          { status: 409 }
        );
      }
      throw error;
    }

    if (!deleted || deleted.length === 0) {
      return NextResponse.json({ error: 'Patient non trouvé' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Patient deleted successfully' });
  } catch (error: any) {
    console.error('[API_ERROR] DELETE /api/patients/[id]:', error);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}
