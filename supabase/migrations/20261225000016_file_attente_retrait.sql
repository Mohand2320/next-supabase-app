-- ============================================================
-- 16. FILE D'ATTENTE : RETRAIT D'UN PATIENT
-- ============================================================
-- Bug corrigé : remove_from_queue renumérotait 1, 2, 3… uniquement les
-- entrées actives. Si un patient TERMINE ou ABSENT occupait déjà la
-- position 1, la contrainte uq_file_attente_date_position était violée et
-- le retrait échouait. On renumérote maintenant toutes les entrées encore
-- affichées (tout sauf ANNULE).
--
-- Même signature : aucun changement côté API. Script rejouable.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION remove_from_queue(
  p_id UUID,
  p_date_jour DATE DEFAULT CURRENT_DATE
) RETURNS VOID AS $$
DECLARE
  v_min_position INTEGER;
BEGIN
  -- Verrou transactionnel : une seule suppression à la fois par jour
  PERFORM pg_advisory_xact_lock(hashtext('remove_from_queue_' || p_date_jour::text));

  -- Position <= 0, unique parmi toutes les entrées du jour
  SELECT LEAST(COALESCE(MIN(position), 0), 1) - 1 INTO v_min_position
  FROM file_attente
  WHERE date_jour = p_date_jour;

  UPDATE file_attente
  SET statut = 'ANNULE', position = v_min_position
  WHERE id = p_id AND date_jour = p_date_jour;

  -- Renuméroter toutes les lignes à position positive (affichées, plus les
  -- éventuelles ANNULE restées à une position positive) : aucune collision possible.
  UPDATE file_attente AS f
  SET position = sub.new_position
  FROM (
    SELECT id, ROW_NUMBER() OVER (ORDER BY (statut = 'ANNULE'), position) AS new_position
    FROM file_attente
    WHERE date_jour = p_date_jour AND position > 0
  ) AS sub
  WHERE f.id = sub.id;
END;
$$ LANGUAGE plpgsql;

COMMIT;
