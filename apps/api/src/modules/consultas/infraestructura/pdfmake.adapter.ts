import { resolve } from 'node:path';
import type { BloquePdf, DocumentoPdf, GeneradorPdfPort } from '../dominio/documento-pdf';

/**
 * Adaptador de PDF con pdfmake (design.md D3): JavaScript puro, sin navegador, apto para 512 MB. Incrusta
 * las familias de DESIGN.md como instancias estaticas (assets/fuentes/LEEME.txt). Sin acceso a URL ni a
 * archivos fuera de las fuentes: el documento no admite imagenes ni enlaces.
 */

// pdfmake no publica tipos para su API de servidor 0.3.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfmake = require('pdfmake') as {
  setFonts(f: Record<string, Record<string, string>>): void;
  setUrlAccessPolicy(p: (url: string) => boolean): void;
  setLocalAccessPolicy?(p: (ruta: string) => boolean): void;
  createPdf(definicion: unknown): { getBuffer(): Promise<Buffer> };
};

/** Misma profundidad desde src/ y desde dist/: apps/api/assets/fuentes. */
const FUENTES = resolve(__dirname, '../../../../assets/fuentes');

/** Roles del panel (apps/web/src/diseno/colores.ts): --color-texto, --color-texto-suave y --color-divisor. */
const TEXTO = '#203843';
const TEXTO_SUAVE = '#537179';
const LINEA = '#E3EBEC';

let configurado = false;

function configurar(): void {
  if (configurado) return;
  const f = (n: string) => resolve(FUENTES, n);
  pdfmake.setFonts({
    DMSans: { normal: f('DMSans-Regular.ttf'), bold: f('DMSans-Bold.ttf'), italics: f('DMSans-Regular.ttf'), bolditalics: f('DMSans-Bold.ttf') },
    Manrope: { normal: f('Manrope-Bold.ttf'), bold: f('Manrope-Bold.ttf'), italics: f('Manrope-Bold.ttf'), bolditalics: f('Manrope-Bold.ttf') },
  });
  pdfmake.setUrlAccessPolicy(() => false);
  pdfmake.setLocalAccessPolicy?.((ruta) => resolve(ruta).startsWith(FUENTES));
  configurado = true;
}

function bloque(b: BloquePdf): unknown {
  switch (b.tipo) {
    case 'titulo':
      return { text: b.texto, font: 'Manrope', fontSize: 15, margin: [0, 14, 0, 6], color: TEXTO };
    case 'subtitulo':
      return { text: b.texto, bold: true, fontSize: 11, margin: [0, 10, 0, 4], color: TEXTO };
    case 'parrafo':
      return { text: b.texto, fontSize: 9.5, margin: [0, 2, 0, 4], color: b.suave ? TEXTO_SUAVE : TEXTO };
    case 'pares':
      return {
        table: { widths: [130, '*'], body: b.pares.map(([k, v]) => [{ text: k, color: TEXTO_SUAVE }, { text: v }]) },
        layout: 'noBorders',
        fontSize: 9.5,
        margin: [0, 2, 0, 6],
      };
    case 'tabla':
      return {
        table: {
          headerRows: 1,
          widths: b.encabezados.map(() => '*'),
          body: [b.encabezados.map((e) => ({ text: e, bold: true })), ...b.filas.map((f) => [...f])],
        },
        layout: {
          hLineColor: () => LINEA,
          vLineColor: () => LINEA,
          paddingTop: () => 3,
          paddingBottom: () => 3,
        },
        fontSize: 9,
        margin: [0, 2, 0, 8],
      };
    case 'separador':
      return { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.6, lineColor: LINEA }], margin: [0, 8, 0, 4] };
  }
}

export class PdfmakeAdapter implements GeneradorPdfPort {
  async generar(d: DocumentoPdf): Promise<Buffer> {
    configurar();
    const definicion = {
      pageSize: 'A4',
      pageMargins: [40, 56, 40, 52],
      info: { title: d.titulo, creator: 'AyniSafe', producer: 'AyniSafe' },
      defaultStyle: { font: 'DMSans', fontSize: 10, color: TEXTO, lineHeight: 1.15 },
      header: { text: d.encabezado, margin: [40, 24, 40, 0], fontSize: 8.5, color: TEXTO_SUAVE },
      footer: (pagina: number, total: number) => ({
        columns: [
          { text: d.leyenda, bold: true },
          { text: `Página ${pagina} de ${total}`, alignment: 'right', width: 90 },
        ],
        margin: [40, 16, 40, 0],
        fontSize: 8.5,
        color: TEXTO_SUAVE,
      }),
      content: [{ text: d.titulo, font: 'Manrope', fontSize: 18, margin: [0, 0, 0, 8] }, ...d.bloques.map(bloque)],
    };
    return pdfmake.createPdf(definicion).getBuffer();
  }
}
