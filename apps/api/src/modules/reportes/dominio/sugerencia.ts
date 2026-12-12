import { DESCRIPCION_MAX, DESCRIPCION_MIN } from './envio';

/**
 * Asistente de redaccion (cambio asistente-redaccion-reporte, RF62): reglas puras de la entrada y de
 * la salida del modelo. La salida del proveedor no es confiable: solo se acepta una categoria activa,
 * una descripcion dentro de los limites del formulario y un booleano, sin ningun campo adicional.
 * Spec `reportes/asistente-redaccion`.
 */
export const TEXTO_MIN = 5;
export const TEXTO_MAX = 1500;

export interface Sugerencia {
  readonly categoriaId: string;
  readonly descripcion: string;
  readonly peligroInmediato: boolean;
}

/** Entrada invalida. `campos` nunca contiene el texto enviado. */
export class ValidacionSugerenciaError extends Error {
  constructor(readonly campos: Readonly<Record<string, string>>) {
    super('Datos invalidos');
    this.name = 'ValidacionSugerenciaError';
  }
}

const MENSAJES = {
  cuerpo: 'El cuerpo de la solicitud no es válido.',
  camposExtra: 'El cuerpo contiene campos no admitidos.',
  texto: `Cuenta lo que pasa en ${TEXTO_MIN} a ${TEXTO_MAX} caracteres.`,
} as const;

const CAMPOS_SALIDA = ['categoriaId', 'descripcion', 'peligroInmediato'] as const;

function comoObjeto(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

/** Largo en puntos de codigo, igual que la descripcion del envio. */
function largo(texto: string): number {
  return [...texto].length;
}

/** Valida `{ texto }` y devuelve el texto recortado. Cualquier otro campo es un error. */
export function validarSolicitudSugerencia(entrada: unknown): string {
  const objeto = comoObjeto(entrada);
  if (!objeto) throw new ValidacionSugerenciaError({ cuerpo: MENSAJES.cuerpo });
  const campos: Record<string, string> = {};
  if (Object.keys(objeto).some((k) => k !== 'texto')) campos.cuerpo = MENSAJES.camposExtra;
  const texto = typeof objeto.texto === 'string' ? objeto.texto.trim() : undefined;
  if (texto === undefined || largo(texto) < TEXTO_MIN || largo(texto) > TEXTO_MAX) campos.texto = MENSAJES.texto;
  if (Object.keys(campos).length > 0 || texto === undefined) throw new ValidacionSugerenciaError(campos);
  return texto;
}

/**
 * Convierte la salida del modelo en una sugerencia o `null` si no cumple el esquema: campos exactos,
 * categoria entre las activas, descripcion de 5 a 1000 caracteres tras recortar y booleano.
 */
export function validarSalidaModelo(salida: unknown, categoriasActivas: ReadonlySet<string>): Sugerencia | null {
  const objeto = comoObjeto(salida);
  if (!objeto) return null;
  const claves = Object.keys(objeto);
  if (claves.length !== CAMPOS_SALIDA.length || claves.some((k) => !(CAMPOS_SALIDA as readonly string[]).includes(k))) return null;
  const { categoriaId, descripcion, peligroInmediato } = objeto;
  if (typeof categoriaId !== 'string' || !categoriasActivas.has(categoriaId)) return null;
  if (typeof descripcion !== 'string') return null;
  const limpia = descripcion.trim();
  if (largo(limpia) < DESCRIPCION_MIN || largo(limpia) > DESCRIPCION_MAX) return null;
  if (typeof peligroInmediato !== 'boolean') return null;
  return { categoriaId, descripcion: limpia, peligroInmediato };
}
