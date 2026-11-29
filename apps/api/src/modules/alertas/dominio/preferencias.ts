/**
 * Preferencias de alertas y ubicacion compartida (P8, spec `alertas/alertas-preventivas`). Validacion
 * pura; los catalogos validos (distritos del piloto y categorias activas) los entrega el llamador.
 */

export interface Preferencias {
  readonly preventivasActivas: boolean;
  readonly distritos: readonly string[];
  readonly categorias: readonly string[];
  readonly cercaniaActiva: boolean;
  readonly seguimientoActivo: boolean;
}

export const MAX_DISTRITOS = 5;

export class ValidacionAlertasError extends Error {
  constructor(readonly campos: readonly string[]) {
    super('Datos de alertas no validos');
    this.name = 'ValidacionAlertasError';
  }
}

/** Valores iniciales (documento 11 §6, precisiones de P8). */
export function preferenciasIniciales(categoriasActivas: readonly string[]): Preferencias {
  return { preventivasActivas: false, distritos: [], categorias: [...categoriasActivas], cercaniaActiva: false, seguimientoActivo: true };
}

const CLAVES = ['preventivasActivas', 'distritos', 'categorias', 'cercaniaActiva', 'seguimientoActivo'] as const;

function lista(valor: unknown, validos: ReadonlySet<string>, max: number): string[] | null {
  if (!Array.isArray(valor) || valor.length > max) return null;
  if (!valor.every((v): v is string => typeof v === 'string' && validos.has(v))) return null;
  return new Set(valor).size === valor.length ? [...valor] : null;
}

/** Reemplazo completo de las preferencias. Cualquier campo invalido, ausente o extra es 422. */
export function validarPreferencias(
  entrada: unknown,
  catalogo: { readonly distritos: ReadonlySet<string>; readonly categorias: ReadonlySet<string> },
): Preferencias {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) throw new ValidacionAlertasError(['cuerpo']);
  const e = entrada as Record<string, unknown>;
  const campos: string[] = Object.keys(e).filter((k) => !(CLAVES as readonly string[]).includes(k));
  for (const k of ['preventivasActivas', 'cercaniaActiva', 'seguimientoActivo'] as const) {
    if (typeof e[k] !== 'boolean') campos.push(k);
  }
  const distritos = lista(e.distritos, catalogo.distritos, MAX_DISTRITOS);
  if (!distritos) campos.push('distritos');
  const categorias = lista(e.categorias, catalogo.categorias, catalogo.categorias.size);
  if (!categorias) campos.push('categorias');
  if (campos.length) throw new ValidacionAlertasError(campos);
  return {
    preventivasActivas: e.preventivasActivas as boolean,
    distritos: distritos!,
    categorias: categorias!,
    cercaniaActiva: e.cercaniaActiva as boolean,
    seguimientoActivo: e.seguimientoActivo as boolean,
  };
}

/** Una lectura de ubicacion: latitud y longitud finitas dentro de rango, sin otros campos. */
export function validarUbicacion(entrada: unknown): { readonly latitud: number; readonly longitud: number } {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) throw new ValidacionAlertasError(['cuerpo']);
  const e = entrada as Record<string, unknown>;
  const campos = Object.keys(e).filter((k) => k !== 'latitud' && k !== 'longitud');
  const lat = e.latitud;
  const lon = e.longitud;
  if (typeof lat !== 'number' || !Number.isFinite(lat) || lat < -90 || lat > 90) campos.push('latitud');
  if (typeof lon !== 'number' || !Number.isFinite(lon) || lon < -180 || lon > 180) campos.push('longitud');
  if (campos.length) throw new ValidacionAlertasError(campos);
  return { latitud: lat as number, longitud: lon as number };
}

const TOKEN = /^[A-Za-z0-9_:.-]{20,4096}$/;

/** Registro de dispositivo push: token del proveedor y plataforma. */
export function validarDispositivo(entrada: unknown): { readonly token: string; readonly plataforma: 'android' | 'ios' } {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) throw new ValidacionAlertasError(['cuerpo']);
  const e = entrada as Record<string, unknown>;
  const campos = Object.keys(e).filter((k) => k !== 'token' && k !== 'plataforma');
  if (typeof e.token !== 'string' || !TOKEN.test(e.token)) campos.push('token');
  if (e.plataforma !== 'android' && e.plataforma !== 'ios') campos.push('plataforma');
  if (campos.length) throw new ValidacionAlertasError(campos);
  return { token: e.token as string, plataforma: e.plataforma as 'android' | 'ios' };
}
