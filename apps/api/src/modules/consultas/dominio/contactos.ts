/**
 * Consolidacion 11 (RF25, RF36): contactos de emergencia que gestiona el administrador y que la app
 * muestra con «Llamar al <numero>». Reglas puras: validacion, orden de grupos y forma publica.
 */
import type { ErroresCampos } from '../../../compartido/errores-administracion';

export const INSTITUCIONES_CONTACTO = ['pnp', 'bomberos', 'samu', 'serenazgo', 'otra'] as const;
export type InstitucionContacto = (typeof INSTITUCIONES_CONTACTO)[number];

export const NOMBRE_INSTITUCION: Readonly<Record<InstitucionContacto, string>> = {
  pnp: 'PNP',
  bomberos: 'Bomberos',
  samu: 'SAMU',
  serenazgo: 'Serenazgo',
  otra: 'Otra institución',
};

export const TODO_EL_PILOTO = 'Todo el piloto';
/** Tope de contactos activos: la lista de la app debe seguir siendo usable. */
export const MAXIMO_CONTACTOS_ACTIVOS = 50;
const NUMERO = /^\+?[0-9]{3,15}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export interface DatosContacto {
  readonly institucion: InstitucionContacto;
  readonly nombre: string;
  readonly numero: string;
  /** null = todo el piloto. */
  readonly distritoId: string | null;
  readonly fuente: string;
  /** AAAA-MM-DD */
  readonly verificadoEn: string;
}

export interface Contacto extends DatosContacto {
  readonly id: string;
  readonly activo: boolean;
  readonly actualizadoEn: Date;
}

/** Forma publica: conserva los campos que la app instalada ya lee y anade `nombre` y `distritoId`. */
export interface ContactoPublico {
  readonly institucion: string;
  readonly nombre: string;
  readonly numero: string;
  readonly cobertura: string;
  readonly distritoId: string | null;
  readonly fuente: string;
  readonly verificadoAt: string;
}

export const CAMPOS_CONTACTO = ['institucion', 'nombre', 'numero', 'distritoId', 'fuente', 'verificadoEn'] as const;

/** Fecha AAAA-MM-DD en hora de Lima (UTC-5, sin horario de verano). */
export function fechaLima(ahora: Date): string {
  return new Date(ahora.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function texto(v: unknown, campo: string, min: number, max: number, campos: ErroresCampos): string | undefined {
  const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (t.length < min || t.length > max) {
    campos[campo] = `Escribe de ${min} a ${max} caracteres.`;
    return undefined;
  }
  return t;
}

/**
 * Valida los campos presentes en `entrada` (todos si `completo`). Devuelve solo los validos; anota los
 * errores por campo sin copiar el valor recibido.
 */
export function validarCamposContacto(
  entrada: Readonly<Record<string, unknown>>,
  completo: boolean,
  distritos: ReadonlySet<string>,
  hoy: string,
  campos: ErroresCampos,
): Partial<DatosContacto> {
  const r: { -readonly [K in keyof DatosContacto]?: DatosContacto[K] } = {};
  const pide = (c: string) => completo || c in entrada;
  if (pide('institucion')) {
    if ((INSTITUCIONES_CONTACTO as readonly unknown[]).includes(entrada.institucion)) r.institucion = entrada.institucion as InstitucionContacto;
    else campos.institucion = 'Elige PNP, Bomberos, SAMU, Serenazgo u otra institución.';
  }
  if (pide('nombre')) r.nombre = texto(entrada.nombre, 'nombre', 3, 80, campos);
  if (pide('numero')) {
    const n = typeof entrada.numero === 'string' ? entrada.numero.replace(/[\s-]/g, '') : '';
    if (NUMERO.test(n)) r.numero = n;
    else campos.numero = 'Escribe de 3 a 15 dígitos, con + inicial opcional.';
  }
  if (pide('distritoId')) {
    if (entrada.distritoId === null || entrada.distritoId === undefined) r.distritoId = null;
    else if (typeof entrada.distritoId === 'string' && distritos.has(entrada.distritoId)) r.distritoId = entrada.distritoId;
    else campos.distritoId = 'Elige un distrito del piloto o «Todo el piloto».';
  }
  if (pide('fuente')) r.fuente = texto(entrada.fuente, 'fuente', 3, 200, campos);
  if (pide('verificadoEn')) {
    const f = entrada.verificadoEn;
    const valida = typeof f === 'string' && FECHA.test(f) && !Number.isNaN(Date.parse(`${f}T00:00:00Z`)) && new Date(`${f}T00:00:00Z`).toISOString().startsWith(f);
    if (!valida) campos.verificadoEn = 'Indica la fecha de verificación (AAAA-MM-DD).';
    else if (f > hoy) campos.verificadoEn = 'La fecha de verificación no puede ser futura.';
    else r.verificadoEn = f;
  }
  for (const k of Object.keys(r) as (keyof DatosContacto)[]) if (r[k] === undefined) delete r[k];
  return r;
}

const ORDEN_INSTITUCION: Readonly<Record<InstitucionContacto, number>> = { pnp: 0, bomberos: 1, samu: 2, serenazgo: 3, otra: 4 };

/** Orden de la app: todo el piloto primero, luego los distritos del catalogo; dentro, institucion y nombre. */
export function ordenarContactos<T extends DatosContacto>(lista: readonly T[], ordenDistritos: readonly string[]): T[] {
  const grupo = (d: string | null) => (d === null ? -1 : ordenDistritos.indexOf(d) === -1 ? ordenDistritos.length : ordenDistritos.indexOf(d));
  return [...lista].sort(
    (a, b) =>
      grupo(a.distritoId) - grupo(b.distritoId) ||
      ORDEN_INSTITUCION[a.institucion] - ORDEN_INSTITUCION[b.institucion] ||
      a.nombre.localeCompare(b.nombre, 'es'),
  );
}

export function aContactoPublico(c: DatosContacto, nombreDistrito: (id: string) => string | undefined): ContactoPublico {
  return {
    institucion: NOMBRE_INSTITUCION[c.institucion],
    nombre: c.nombre,
    numero: c.numero,
    cobertura: c.distritoId ? (nombreDistrito(c.distritoId) ?? c.distritoId) : TODO_EL_PILOTO,
    distritoId: c.distritoId,
    fuente: c.fuente,
    verificadoAt: c.verificadoEn,
  };
}
