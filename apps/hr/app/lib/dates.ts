/** Découpage manuel plutôt que `new Date(value)` : une date "AAAA-MM-JJ" sans
 *  heure est lue en UTC par `Date`, et s'affiche la veille dans un fuseau en
 *  arrière d'UTC. */
export function formatDate(value: string | null): string {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

/** La date du jour, en heure locale, au format "AAAA-MM-JJ". */
export function isoDuJour(decalageJours = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + decalageJours);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
