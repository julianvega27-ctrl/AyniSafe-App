/**
 * Modelo neutral de un documento PDF (cambio panel-admin-reportes-periodo, design.md D3). Los informes se
 * arman como esta estructura, ya sin datos excluidos, y el adaptador solo la maqueta: las exclusiones se
 * prueban aqui sin abrir el PDF.
 */

export type BloquePdf =
  | { readonly tipo: 'titulo'; readonly texto: string }
  | { readonly tipo: 'subtitulo'; readonly texto: string }
  | { readonly tipo: 'parrafo'; readonly texto: string; readonly suave?: boolean }
  /** Pares etiqueta–valor, por ejemplo los datos de un incidente. */
  | { readonly tipo: 'pares'; readonly pares: readonly (readonly [string, string])[] }
  | { readonly tipo: 'tabla'; readonly encabezados: readonly string[]; readonly filas: readonly (readonly string[])[] }
  | { readonly tipo: 'separador' };

export interface DocumentoPdf {
  /** Titulo de la primera pagina y de los metadatos del archivo. */
  readonly titulo: string;
  /** Linea fija del encabezado de cada pagina (sede y periodo). */
  readonly encabezado: string;
  /** Leyenda del pie de cada pagina, junto al numero de pagina. */
  readonly leyenda: string;
  readonly bloques: readonly BloquePdf[];
}

/** Puerto hacia la biblioteca de PDF: recibe el documento armado y devuelve sus bytes. */
export interface GeneradorPdfPort {
  generar(documento: DocumentoPdf): Promise<Buffer>;
}

export const LEYENDA_DATOS_PERSONALES = 'Documento interno con datos personales. No difundir.';
export const LEYENDA_AGREGADOS = 'Documento interno. Cifras agregadas, sin datos personales.';

const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;
const dos = (n: number) => String(n).padStart(2, '0');

/** «dd/mm/aaaa hh:mm» en hora de Lima. */
export function instanteLima(instante: Date | string): string {
  const d = new Date(new Date(instante).getTime() - DESFASE_LIMA_MS);
  return `${dos(d.getUTCDate())}/${dos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`;
}

/** «dd/mm/aaaa» en hora de Lima. */
export function fechaLimaLegible(instante: Date | string): string {
  return instanteLima(instante).slice(0, 10);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «noviembre de 2026» a partir de AAAA-MM-DD. */
export function mesLegible(fecha: string): string {
  return `${MESES[Number(fecha.slice(5, 7)) - 1]} de ${fecha.slice(0, 4)}`;
}

/** Minutos como «2 h 05 min» o «45,3 min». */
export function duracionLegible(minutos: number | null): string {
  if (minutos === null) return 'Sin datos suficientes';
  if (minutos < 60) return `${String(minutos).replace('.', ',')} min`;
  const total = Math.round(minutos);
  const h = Math.floor(total / 60);
  if (h < 48) return `${h} h ${dos(total % 60)} min`;
  return `${(minutos / 1440).toFixed(1).replace('.', ',')} días`;
}
