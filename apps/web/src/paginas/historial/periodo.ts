/** Fecha local (yyyy-mm-dd, hora de Peru) a instante ISO: inicio del dia, o inicio del dia siguiente para «hasta». */
export function instante(diaLocal: string, finDelDia: boolean): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(diaLocal)) return undefined;
  const t = new Date(`${diaLocal}T00:00:00-05:00`);
  if (finDelDia) t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString();
}
