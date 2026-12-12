/**
 * EQ-22 (cambio asistente-redaccion-reporte, design D7): agregacion pura de la precision del asistente.
 * Cada fila es un envio con sugerencia aplicada, reducido a tres nombres de categoria; la salida solo
 * tiene cantidades y porcentajes, sin referencias, fechas ni identificadores.
 */
export interface FilaMedicion {
  /** Categoria de la sugerencia aplicada por el ciudadano. */
  readonly sugerida: string;
  /** Categoria con la que el ciudadano envio el reporte. */
  readonly enviada: string;
  /** Categoria vigente, que ya incluye la correccion del operador (RF11). */
  readonly vigente: string;
}

export interface Conteo {
  readonly total: number;
  readonly coincideVigente: number;
  readonly coincideEnviada: number;
  readonly corregidasPorOperador: number;
  /** Porcentajes con un decimal; null sin envios. */
  readonly porcentajeVigente: number | null;
  readonly porcentajeEnviada: number | null;
}

export interface MedicionAsistente extends Conteo {
  /** Por categoria sugerida, en orden alfabetico. */
  readonly porCategoria: readonly ({ readonly categoria: string } & Conteo)[];
}

const porcentaje = (parte: number, total: number): number | null => (total ? Math.round((parte / total) * 1000) / 10 : null);

function contar(filas: readonly FilaMedicion[]): Conteo {
  const total = filas.length;
  const coincideVigente = filas.filter((f) => f.sugerida === f.vigente).length;
  const coincideEnviada = filas.filter((f) => f.sugerida === f.enviada).length;
  const corregidasPorOperador = filas.filter((f) => f.enviada !== f.vigente).length;
  return {
    total,
    coincideVigente,
    coincideEnviada,
    corregidasPorOperador,
    porcentajeVigente: porcentaje(coincideVigente, total),
    porcentajeEnviada: porcentaje(coincideEnviada, total),
  };
}

export function agregarMedicion(filas: readonly FilaMedicion[]): MedicionAsistente {
  const grupos = new Map<string, FilaMedicion[]>();
  for (const f of filas) grupos.set(f.sugerida, [...(grupos.get(f.sugerida) ?? []), f]);
  const porCategoria = [...grupos.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([categoria, del]) => ({ categoria, ...contar(del) }));
  return { ...contar(filas), porCategoria };
}
