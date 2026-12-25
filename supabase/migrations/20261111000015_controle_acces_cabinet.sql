-- ============================================================
-- 15. CONTRÔLE D'ACCÈS — CABINET UNIQUE (1 dentiste + assistantes)
-- ============================================================
-- Règle métier :
--   * dentiste  : accès à tout (y compris gestion des utilisateurs et finances)
--   * assistant : accès à tout SAUF gestion des utilisateurs et finances
--   * un compte désactivé (is_active = false) n'a accès à rien
--   * un visiteur non connecté (anon) n'a accès à rien
-- Les finances ne sont pas une table : c'est un agrégat de seances.prix
-- (prix visibles par les assistantes à la saisie). Le tableau de bord
-- finances est donc protégé côté application (API + page).
--
-- Script idempotent : peut être rejoué sans erreur.
-- ============================================================

BEGIN;

-- ─── 0. PRÉREQUIS (migrations 01 à 14 appliquées) ────────────
DO $$
DECLARE
  v_missing TEXT[] := ARRAY[]::TEXT[];
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_profiles', 'dentistes', 'assistants', 'patients', 'profils_medicaux',
    'seances', 'seance_actes', 'rendez_vous', 'file_attente',
    'actes_medicaux', 'catalogues_actes', 'catalogue_actes_items'
  ]
  LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      v_missing := v_missing || t;
    END IF;
  END LOOP;

  IF to_regtype('public.type_denture_enum') IS NULL THEN
    v_missing := v_missing || 'type type_denture_enum'::TEXT;
  END IF;

  IF array_length(v_missing, 1) > 0 THEN
    RAISE EXCEPTION 'Migration 15 annulée : objets manquants (%). Appliquer d''abord les migrations 01 à 14.',
      array_to_string(v_missing, ', ');
  END IF;
END $$;

-- ─── 1. FONCTIONS D'ACCÈS ────────────────────────────────────

CREATE OR REPLACE FUNCTION is_active_staff()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_profiles
    WHERE user_id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION is_dentiste()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_profiles
    WHERE user_id = auth.uid() AND is_active = true AND role = 'dentiste'
  );
$$;

-- Dentiste du cabinet (cabinet unique) : le premier dentiste actif
CREATE OR REPLACE FUNCTION cabinet_dentiste_id()
RETURNS UUID LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public AS $$
  SELECT dentiste_id FROM user_profiles
  WHERE role = 'dentiste' AND is_active = true AND dentiste_id IS NOT NULL
  ORDER BY created_at
  LIMIT 1;
$$;

COMMENT ON FUNCTION is_active_staff() IS 'Vrai si l''utilisateur courant a un profil actif (dentiste ou assistant)';
COMMENT ON FUNCTION is_dentiste() IS 'Vrai si l''utilisateur courant est le dentiste (actif) du cabinet';
COMMENT ON FUNCTION cabinet_dentiste_id() IS 'dentiste_id du dentiste du cabinet (cabinet unique)';

-- ─── 2. RLS : SUPPRESSION DE TOUTES LES ANCIENNES POLITIQUES ──

ALTER TABLE file_attente ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'user_profiles', 'dentistes', 'assistants',
        'patients', 'profils_medicaux',
        'seances', 'seance_actes', 'rendez_vous', 'file_attente',
        'actes_medicaux', 'catalogues_actes', 'catalogue_actes_items'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- ─── 3. RLS : NOUVELLES POLITIQUES ───────────────────────────

-- Données cliniques et organisationnelles : tout le personnel actif, toutes opérations
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'patients', 'profils_medicaux',
    'seances', 'seance_actes', 'rendez_vous', 'file_attente',
    'actes_medicaux', 'catalogues_actes', 'catalogue_actes_items'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL TO authenticated USING (is_active_staff()) WITH CHECK (is_active_staff())',
      t || '_staff', t
    );
  END LOOP;
END $$;

-- Fiches du personnel : lecture par tout le personnel, écriture par le dentiste
ALTER TABLE dentistes ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistants ENABLE ROW LEVEL SECURITY;

CREATE POLICY dentistes_select ON dentistes FOR SELECT TO authenticated USING (is_active_staff());
CREATE POLICY dentistes_write  ON dentistes FOR ALL    TO authenticated USING (is_dentiste()) WITH CHECK (is_dentiste());
CREATE POLICY assistants_select ON assistants FOR SELECT TO authenticated USING (is_active_staff());
CREATE POLICY assistants_write  ON assistants FOR ALL    TO authenticated USING (is_dentiste()) WITH CHECK (is_dentiste());
-- Une assistante peut modifier sa propre fiche (page Profil)
CREATE POLICY assistants_update_self ON assistants FOR UPDATE TO authenticated
  USING (id = (SELECT assistant_id FROM user_profiles WHERE user_id = auth.uid() AND is_active))
  WITH CHECK (id = (SELECT assistant_id FROM user_profiles WHERE user_id = auth.uid() AND is_active));

-- Profils utilisateurs : chacun lit le sien, le dentiste lit tout.
-- Aucune écriture via la clé anon : la gestion des comptes passe par les
-- Server Actions (clé service_role) qui vérifient le rôle dentiste.
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY user_profiles_select ON user_profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_dentiste());

-- ─── 4. VUES : APPLIQUER LA RLS DE L'APPELANT ────────────────
-- Sans security_invoker, une vue s'exécute avec les droits de son
-- propriétaire et contourne la RLS (lisible par anon).

ALTER VIEW IF EXISTS v_fiche_patient SET (security_invoker = true);
ALTER VIEW IF EXISTS v_historique_seances SET (security_invoker = true);

-- ─── 5. FONCTIONS MÉTIER CORRIGÉES ───────────────────────────

-- 5a. Clôture d'un RDV : la séance reprend le dentiste du RDV
CREATE OR REPLACE FUNCTION convertir_rdv_en_seance(p_rdv_id UUID)
RETURNS UUID LANGUAGE plpgsql
SET search_path = public AS $$
DECLARE
  v_rdv rendez_vous%ROWTYPE;
  v_seance_id UUID;
BEGIN
  SELECT * INTO v_rdv FROM rendez_vous WHERE id = p_rdv_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RDV non trouvé : %', p_rdv_id;
  END IF;

  IF v_rdv.statut NOT IN ('CONFIRME', 'PLANIFIE') THEN
    RAISE EXCEPTION 'Le RDV doit être PLANIFIE ou CONFIRME pour être converti (statut actuel : %)', v_rdv.statut;
  END IF;

  IF v_rdv.patient_id IS NOT NULL THEN
    INSERT INTO seances (patient_id, dentiste_id, date_heure, type_denture)
    VALUES (v_rdv.patient_id, COALESCE(v_rdv.dentiste_id, cabinet_dentiste_id()), v_rdv.date_heure, 'ADULTE')
    RETURNING id INTO v_seance_id;

    UPDATE rendez_vous
    SET statut = 'TERMINE', seance_id = v_seance_id
    WHERE id = p_rdv_id;
  ELSE
    UPDATE rendez_vous
    SET statut = 'TERMINE'
    WHERE id = p_rdv_id;
  END IF;

  RETURN v_seance_id;
END;
$$;

COMMENT ON FUNCTION convertir_rdv_en_seance IS 'Crée une Seance depuis un RendezVous (avec son dentiste) et passe son statut à TERMINE. Supporte les RDV_MINIMAL (sans patient).';

-- 5b. RDV déjà TERMINE rattaché après coup à un patient : crée la séance manquante
CREATE OR REPLACE FUNCTION convertir_rdv_en_seance_post_conversion(p_rdv_id UUID, p_patient_id UUID)
RETURNS UUID LANGUAGE plpgsql
SET search_path = public AS $$
DECLARE
  v_rdv rendez_vous%ROWTYPE;
  v_seance_id UUID;
BEGIN
  SELECT * INTO v_rdv FROM rendez_vous WHERE id = p_rdv_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RDV non trouvé : %', p_rdv_id;
  END IF;

  IF v_rdv.statut <> 'TERMINE' THEN
    RAISE EXCEPTION 'Le RDV doit être TERMINE (statut actuel : %)', v_rdv.statut;
  END IF;

  -- Idempotent : séance déjà créée
  IF v_rdv.seance_id IS NOT NULL THEN
    RETURN v_rdv.seance_id;
  END IF;

  INSERT INTO seances (patient_id, dentiste_id, date_heure, type_denture)
  VALUES (p_patient_id, COALESCE(v_rdv.dentiste_id, cabinet_dentiste_id()), v_rdv.date_heure, 'ADULTE')
  RETURNING id INTO v_seance_id;

  UPDATE rendez_vous
  SET patient_id = p_patient_id, seance_id = v_seance_id
  WHERE id = p_rdv_id;

  RETURN v_seance_id;
END;
$$;

COMMENT ON FUNCTION convertir_rdv_en_seance_post_conversion IS 'Crée la séance d''un RDV déjà TERMINE après rattachement à un patient (idempotent).';

-- 5c. Feuille de soins : réservée au personnel actif, dentiste par défaut
CREATE OR REPLACE FUNCTION enregistrer_feuille_de_soins(
  p_seance_id UUID,
  p_patient_id UUID,
  p_dentiste_id UUID,
  p_date_heure TIMESTAMPTZ,
  p_observations TEXT,
  p_type_denture type_denture_enum,
  p_localisation TEXT[],
  p_actes JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seance_id UUID;
  v_dentiste_id UUID;
  v_acte_item JSONB;
  v_total NUMERIC(10,2) := 0;
  v_acte_prix NUMERIC(10,2);
  v_acte_quantite INTEGER;
  v_acte_local TEXT[];
BEGIN
  -- Contrôle d'accès : la fonction est SECURITY DEFINER (contourne la RLS)
  IF NOT is_active_staff() THEN
    RAISE EXCEPTION 'Accès refusé' USING ERRCODE = '42501';
  END IF;

  IF p_actes IS NULL OR jsonb_array_length(p_actes) = 0 THEN
    RAISE EXCEPTION 'Impossible d''enregistrer une feuille de soins sans actes.';
  END IF;

  v_dentiste_id := COALESCE(p_dentiste_id, cabinet_dentiste_id());

  IF p_seance_id IS NULL THEN
    INSERT INTO seances (patient_id, dentiste_id, date_heure, observations, type_denture, localisation, prix)
    VALUES (p_patient_id, v_dentiste_id, p_date_heure, p_observations, p_type_denture, p_localisation, 0)
    RETURNING id INTO v_seance_id;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM seances WHERE id = p_seance_id AND patient_id = p_patient_id) THEN
      RAISE EXCEPTION 'La séance spécifiée n''appartient pas au patient (ou n''existe pas).';
    END IF;

    UPDATE seances
    SET observations = p_observations,
        type_denture = p_type_denture,
        localisation = p_localisation,
        date_heure = p_date_heure,
        dentiste_id = v_dentiste_id
    WHERE id = p_seance_id;

    v_seance_id := p_seance_id;

    DELETE FROM seance_actes WHERE seance_id = v_seance_id;
  END IF;

  FOR v_acte_item IN SELECT * FROM jsonb_array_elements(p_actes)
  LOOP
    v_acte_prix := (v_acte_item->>'prix_applique')::NUMERIC;
    v_acte_quantite := (v_acte_item->>'quantite')::INTEGER;

    IF v_acte_prix IS NULL OR v_acte_prix < 0 OR v_acte_quantite IS NULL OR v_acte_quantite < 1 THEN
      RAISE EXCEPTION 'Prix ou quantité invalide pour l''acte %', v_acte_item->>'acte_id';
    END IF;

    SELECT array_agg(elem) INTO v_acte_local
    FROM jsonb_array_elements_text(v_acte_item->'localisation') AS elem;

    IF v_acte_local IS NULL THEN
      v_acte_local := '{}'::TEXT[];
    END IF;

    INSERT INTO seance_actes (seance_id, acte_id, quantite, prix_applique, localisation)
    VALUES (v_seance_id, (v_acte_item->>'acte_id')::UUID, v_acte_quantite, v_acte_prix, v_acte_local);

    v_total := v_total + (v_acte_prix * v_acte_quantite);
  END LOOP;

  UPDATE seances SET prix = v_total WHERE id = v_seance_id;

  RETURN v_seance_id;
END;
$$;

COMMENT ON FUNCTION enregistrer_feuille_de_soins IS 'Insère/Met à jour atomiquement une séance et ses actes. Réservé au personnel actif.';

-- 5d. Séances existantes sans dentiste (créées par l'ancienne clôture de RDV)
UPDATE seances s
SET dentiste_id = r.dentiste_id
FROM rendez_vous r
WHERE r.seance_id = s.id AND s.dentiste_id IS NULL AND r.dentiste_id IS NOT NULL;

UPDATE seances
SET dentiste_id = cabinet_dentiste_id()
WHERE dentiste_id IS NULL AND cabinet_dentiste_id() IS NOT NULL;

-- ─── 6. DROITS D'EXÉCUTION DES FONCTIONS ─────────────────────
-- Par défaut PostgreSQL accorde EXECUTE à PUBLIC (donc à anon).

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT  EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;

COMMIT;
