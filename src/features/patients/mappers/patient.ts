export const apiToDb = (obj: any) => {
  const mapped: any = {};
  if (obj.first_name !== undefined) mapped.prenom = obj.first_name;
  if (obj.last_name !== undefined) mapped.nom = obj.last_name;
  if (obj.date_of_birth !== undefined) mapped.date_naissance = obj.date_of_birth || null;
  if (obj.gender !== undefined) {
    // DB enum only supports 'M' or 'F' — map 'Other' -> 'F' (fallback)
    mapped.sexe = obj.gender === 'M' ? 'M' : (obj.gender === 'F' ? 'F' : 'F');
  }
  if (obj.address !== undefined) mapped.adresse = obj.address;
  if (obj.phone !== undefined) mapped.telephone = obj.phone;
  if (obj.email !== undefined) mapped.email = obj.email;
  if (obj.insurance_number !== undefined) mapped.num_assurance = obj.insurance_number || null;
  if (obj.blood_type !== undefined) mapped.groupe_sanguin = obj.blood_type || null;
  return mapped;
};

export const dbToApi = (row: any) => {
  if (!row) return row;
  return {
    id: row.id,
    first_name: row.prenom ?? row.first_name,
    last_name: row.nom ?? row.last_name,
    date_of_birth: row.date_naissance ?? row.date_of_birth,
    gender: row.sexe ?? row.gender,
    address: row.adresse ?? row.address,
    phone: row.telephone ?? row.phone,
    email: row.email,
    insurance_number: row.num_assurance,
    blood_type: row.groupe_sanguin,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

/** « Pénicilline, Latex » → ['Pénicilline', 'Latex']. Vide → [] (colonnes NOT NULL). */
const toTextArray = (value: unknown): string[] => {
  const items = Array.isArray(value) ? value : String(value ?? '').split(/[,\n]/);
  return items.map((item) => String(item).trim()).filter(Boolean);
};

export const profileApiToDb = (obj: any) => {
  const mapped: { allergies?: string[]; antecedents?: string[]; diabete?: boolean } = {};
  if (obj.allergies !== undefined) mapped.allergies = toTextArray(obj.allergies);
  if (obj.medical_history !== undefined) mapped.antecedents = toTextArray(obj.medical_history);
  if (obj.has_diabetes !== undefined) mapped.diabete = obj.has_diabetes;
  return mapped;
};
