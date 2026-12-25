/**
 * Nettoie un texte saisi par l'utilisateur avant de l'insérer dans un filtre
 * PostgREST `.or('col.ilike.%…%,…')`.
 *
 * Dans ce format, `,` sépare les conditions, `(` `)` délimitent les groupes,
 * `%` `_` `*` sont des jokers et `\` échappe. Les laisser passer casse la
 * requête ou modifie le filtre : on les remplace par un espace.
 */
export function sanitizeSearchTerm(value: string | null | undefined): string {
  if (!value) return '';
  return value.replace(/[,()%_*\\"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
}
