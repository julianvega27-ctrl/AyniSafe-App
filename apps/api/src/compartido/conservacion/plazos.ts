/**
 * Plazos de conservacion del piloto (consolidacion 10; documento 11 §7; design.md D1). Reglas puras:
 * sin reloj propio ni acceso a datos. La base de un incidente es su cierre o, si es un duplicado
 * vinculado, el cierre de su principal (spec `plataforma/conservacion-datos`, «Base de los plazos»).
 */

export const PLAZOS = ['analisis', 'sanitario', 'fotos', 'descartado', 'expediente'] as const;
export type Plazo = (typeof PLAZOS)[number];

const DIA_MS = 24 * 60 * 60 * 1000;

export const DIAS_SANITARIO = 30;
export const DIAS_ANALISIS = 30;
export const DIAS_DESCARTADO = 30;
export const DIAS_FOTOS = 90;
export const MESES_EXPEDIENTE = 12;
/** Auditoria independiente del incidente: 12 meses desde cada evento. */
export const MESES_AUDITORIA = 12;
/** Eventos del Outbox con todas sus entregas procesadas (decision del 30/11/2026). */
export const DIAS_OUTBOX = 7;
/** Tareas completadas: se conservan tras completar el expediente, como la rotacion de backups. */
export const DIAS_TAREAS_COMPLETADAS = 30;
/** Casos abiertos que se informan para la revision mensual (documento 11 §7). */
export const DIAS_ABIERTO_REVISION = 90;
/** El plazo mas corto: un incidente cerrado hace menos no tiene nada vencido. */
export const DIAS_PLAZO_MINIMO = 30;

/** Marca fija que sustituye los motivos del historial de un descarte vencido (design.md D6). */
export const MARCA_MOTIVO = '[Eliminado por plazo de conservación]';

export type Resultado = 'ATENDIDO' | 'DESCARTADO' | string | null;

export interface BaseConservacion {
  /** Cierre propio o de la principal. Null mientras siga abierto: no vence nada. */
  readonly base: Date | null;
  readonly resultado: Resultado;
}

export function restarDias(instante: Date, dias: number): Date {
  return new Date(instante.getTime() - dias * DIA_MS);
}

export function sumarDias(instante: Date, dias: number): Date {
  return new Date(instante.getTime() + dias * DIA_MS);
}

/**
 * Suma meses de calendario en UTC. Si el dia no existe en el mes de destino (29 de febrero, 31 de
 * abril), se usa el ultimo dia de ese mes en lugar de desbordar al siguiente.
 */
export function sumarMeses(instante: Date, meses: number): Date {
  const r = new Date(instante.getTime());
  const dia = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(dia, ultimo));
  return r;
}

export function restarMeses(instante: Date, meses: number): Date {
  return sumarMeses(instante, -meses);
}

/** Instante en que vence el plazo, o null si no aplica (abierto, o `descartado` de un atendido). */
export function vencimiento(plazo: Plazo, b: BaseConservacion): Date | null {
  if (!b.base) return null;
  const descartado = b.resultado === 'DESCARTADO';
  switch (plazo) {
    case 'analisis':
      return sumarDias(b.base, DIAS_ANALISIS);
    case 'sanitario':
      return sumarDias(b.base, DIAS_SANITARIO);
    case 'descartado':
      return descartado ? sumarDias(b.base, DIAS_DESCARTADO) : null;
    case 'fotos':
      return sumarDias(b.base, descartado ? DIAS_DESCARTADO : DIAS_FOTOS);
    case 'expediente':
      return sumarMeses(b.base, MESES_EXPEDIENTE);
  }
}

/** Plazos vencidos en `ahora`, en el orden de PLAZOS. Vence al alcanzar exactamente el instante. */
export function plazosVencidos(b: BaseConservacion, ahora: Date): Plazo[] {
  return PLAZOS.filter((p) => {
    const v = vencimiento(p, b);
    return v !== null && ahora.getTime() >= v.getTime();
  });
}

/** Espera antes del siguiente intento: 1 min, duplicando hasta 6 h. La conservacion no se abandona. */
export function esperaReintentoConservacion(intentos: number): number {
  const base = 60 * 1000;
  const tope = 6 * 60 * 60 * 1000;
  return Math.min(tope, base * 2 ** Math.max(0, Math.min(intentos - 1, 20)));
}
