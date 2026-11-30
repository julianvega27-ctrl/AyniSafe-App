/**
 * Dominio de avisos (P8, spec `alertas/avisos`). Reglas puras: tipos, plantillas sin datos privados,
 * claves de deduplicacion y vigencias. El texto se construye solo con valores enumerados (estado,
 * resultado, institucion, papel) y nombres de catalogo (categoria, distrito) mas la referencia
 * publica: nunca descripcion, motivo, resumen, telefono, codigo, datos sanitarios ni coordenadas.
 */

export const TIPOS_AVISO = [
  'AUTOR_ESTADO',
  'AUTOR_VINCULO',
  'PREVENTIVA',
  'OPERADOR_CASO_NUEVO',
  'OPERADOR_INCORPORACION',
  'OPERADOR_ASIGNACION',
  'OPERADOR_REASIGNACION',
  'OPERADOR_LIBERACION',
  'ADMIN_DESIGNACION',
  'ADMIN_REASIGNACION',
] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];

/** Tipos cuyo destino es un incidente que el usuario puede abrir (autor u operador). */
const CON_INCIDENTE: ReadonlySet<TipoAviso> = new Set([
  'AUTOR_ESTADO',
  'AUTOR_VINCULO',
  'OPERADOR_CASO_NUEVO',
  'OPERADOR_INCORPORACION',
  'OPERADOR_ASIGNACION',
]);

export const HORA_MS = 60 * 60 * 1000;
export const DIA_MS = 24 * HORA_MS;
/** Documento 11 §7: avisos hasta 90 dias. */
export const VIGENCIA_AVISO_MS = 90 * DIA_MS;
/** Documento 11 §6: preventivas solo de incidentes ocurridos en las ultimas 24 h. */
export const VENTANA_PREVENTIVA_MS = DIA_MS;
/** Precisiones de P8: ningun push se envia pasadas 24 h desde la creacion del aviso. */
export const EDAD_MAXIMA_PUSH_MS = DIA_MS;
/** Ubicacion compartida valida 24 h. */
export const VIGENCIA_UBICACION_MS = DIA_MS;
export const RADIO_CERCANIA_INICIAL_M = 1000;

export const LIMITE_AVISOS = 50;

/** Prefijos de clave por familia de hecho (design.md, decision 4). */
export type PrefijoClave = 'autor' | 'ruta' | 'asig' | 'designa' | 'reasig' | 'prev';

export function claveAviso(prefijo: PrefijoClave, id: string): string {
  return `${prefijo}:${id}`;
}

const ETIQUETA_ESTADO: Readonly<Record<string, string>> = {
  REGISTRADO: 'Registrado',
  EN_REVISION: 'En revisión',
  EN_ATENCION: 'En atención',
  'CERRADO:ATENDIDO': 'Cerrado · Atendido',
  'CERRADO:DESCARTADO': 'Cerrado · Descartado',
  CERRADO: 'Cerrado',
};

const ETIQUETA_INSTITUCION: Readonly<Record<string, string>> = {
  pnp: 'PNP',
  bomberos: 'Bomberos',
  samu: 'SAMU',
  serenazgo: 'Serenazgo',
};

/** Etiqueta del estado (o `CERRADO:<resultado>`); null si el valor no es un estado conocido. */
export function etiquetaEstado(valor: string | null): string | null {
  return valor ? (ETIQUETA_ESTADO[valor] ?? null) : null;
}

export function etiquetaInstitucion(valor: string): string {
  return ETIQUETA_INSTITUCION[valor] ?? 'Institución';
}

export interface ContextoAviso {
  readonly referencia: string;
  readonly categoria: string;
  readonly distrito: string | null;
}

export interface ContenidoAviso {
  readonly titulo: string;
  readonly mensaje: string;
}

const recortar = (t: string, max: number): string => (t.length <= max ? t : `${t.slice(0, max - 1)}…`);
const contenido = (titulo: string, mensaje: string): ContenidoAviso => ({ titulo: recortar(titulo, 80), mensaje: recortar(mensaje, 200) });

/** Antiguedad legible de la ocurrencia: «hace 35 min», «hace 3 h». */
export function antiguedad(ocurridoEn: Date, ahora: Date): string {
  const min = Math.max(0, Math.floor((ahora.getTime() - ocurridoEn.getTime()) / 60_000));
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.floor(min / 60)} h`;
}

export type DatosPlantilla =
  | { readonly tipo: 'AUTOR_ESTADO'; readonly estado: string }
  | { readonly tipo: 'AUTOR_VINCULO' }
  | { readonly tipo: 'PREVENTIVA'; readonly ocurridoEn: Date; readonly ahora: Date }
  | { readonly tipo: 'OPERADOR_CASO_NUEVO' | 'OPERADOR_INCORPORACION'; readonly institucion: string; readonly papel: string }
  | { readonly tipo: 'OPERADOR_ASIGNACION' | 'OPERADOR_REASIGNACION' | 'OPERADOR_LIBERACION' }
  | { readonly tipo: 'ADMIN_DESIGNACION'; readonly sinDistrito: boolean }
  | { readonly tipo: 'ADMIN_REASIGNACION' };

/** Texto del aviso. Solo usa enumerados, nombres de catalogo y la referencia publica. */
export function plantillaAviso(c: ContextoAviso, d: DatosPlantilla): ContenidoAviso {
  const base = `${c.referencia} · ${c.categoria}`;
  switch (d.tipo) {
    case 'AUTOR_ESTADO':
      return contenido('Tu reporte cambió de estado', `${base}: ${etiquetaEstado(d.estado) ?? 'Estado actualizado'}.`);
    case 'AUTOR_VINCULO':
      return contenido('Tu reporte se atiende junto a otro', `${base}: se coordina con otro reporte del mismo hecho.`);
    case 'PREVENTIVA':
      return contenido(
        `${c.categoria} en ${c.distrito ?? 'tu zona'}`,
        `Incidente verificado, ocurrido ${antiguedad(d.ocurridoEn, d.ahora)}. Toca para verlo en el mapa.`,
      );
    case 'OPERADOR_CASO_NUEVO':
    case 'OPERADOR_INCORPORACION': {
      const papel = d.papel === 'principal' ? 'principal' : 'de apoyo';
      const titulo = d.tipo === 'OPERADOR_CASO_NUEVO' ? `Nuevo caso: ${c.categoria}` : 'Tu institución se incorporó a un caso';
      return contenido(titulo, `${base} · ${c.distrito ?? 'Distrito pendiente'}. ${etiquetaInstitucion(d.institucion)} participa como ${papel}.`);
    }
    case 'OPERADOR_ASIGNACION':
      return contenido('Caso asignado', `${base}: ahora eres responsable de este caso.`);
    case 'OPERADOR_REASIGNACION':
      return contenido('Caso reasignado', `${base}: el caso se asignó a otro operador.`);
    case 'OPERADOR_LIBERACION':
      return contenido('Caso liberado', `${base}: ya no eres responsable de este caso.`);
    case 'ADMIN_DESIGNACION':
      return contenido(
        'Designación pendiente',
        `${base}: ${d.sinDistrito ? 'el distrito está pendiente' : 'falta una sede habilitada'}. Designa la atención desde Inicio.`,
      );
    case 'ADMIN_REASIGNACION':
      return contenido('Reasignación pendiente', `${base}: el responsable ya no está disponible. Reasigna el caso.`);
  }
}

export interface AvisoVista {
  readonly id: string;
  readonly tipo: TipoAviso;
  readonly titulo: string;
  readonly mensaje: string;
  readonly creadoEn: string;
  readonly leido: boolean;
  readonly incidenteId?: string;
  /** Solo avisos al autor: referencia publica de su propio caso (abre Mis reportes). */
  readonly referencia?: string;
  readonly distritoId?: string;
}

/**
 * Representacion publica del aviso (lista cerrada de campos). El preventivo nunca expone el
 * identificador interno del incidente: lleva el distrito para abrir el mapa filtrado.
 */
export function vistaAviso(a: {
  readonly id: string;
  readonly tipo: TipoAviso;
  readonly titulo: string;
  readonly mensaje: string;
  readonly creadoEn: Date;
  readonly leidoEn: Date | null;
  readonly incidenteId: string | null;
  readonly referencia?: string | null;
  readonly distritoId: string | null;
}): AvisoVista {
  return {
    id: a.id,
    tipo: a.tipo,
    titulo: a.titulo,
    mensaje: a.mensaje,
    creadoEn: a.creadoEn.toISOString(),
    leido: a.leidoEn !== null,
    ...(CON_INCIDENTE.has(a.tipo) && a.incidenteId ? { incidenteId: a.incidenteId } : {}),
    ...(a.tipo.startsWith('AUTOR_') && a.referencia ? { referencia: a.referencia } : {}),
    ...(a.tipo === 'PREVENTIVA' && a.distritoId ? { distritoId: a.distritoId } : {}),
  };
}

/** Comprobacion de caducidad del preventivo, al generarlo y al entregar el push. */
export function preventivaVigente(
  p: { readonly vigente: boolean; readonly reservada: boolean; readonly ocurridoEn: Date } | null,
  estado: string | null,
  ahora: Date,
  ventanaMs: number = VENTANA_PREVENTIVA_MS,
): boolean {
  return (
    p !== null &&
    p.vigente &&
    !p.reservada &&
    estado !== null &&
    estado !== 'CERRADO' &&
    ahora.getTime() - p.ocurridoEn.getTime() < ventanaMs
  );
}

/** Distancia en metros entre dos puntos (haversine). La misma formula usa la consulta SQL. */
export function distanciaMetros(a: { readonly lat: number; readonly lon: number }, b: { readonly lat: number; readonly lon: number }): number {
  const R = 6_371_000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
