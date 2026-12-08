import { describe, expect, it } from '@jest/globals';
import { PdfmakeAdapter } from '../../src/modules/consultas/infraestructura/pdfmake.adapter';
import { LEYENDA_DATOS_PERSONALES, type DocumentoPdf } from '../../src/modules/consultas/dominio/documento-pdf';

const paginas = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

describe('Adaptador pdfmake (design.md D3)', () => {
  it('produce un PDF valido con todos los tipos de bloque', async () => {
    const doc: DocumentoPdf = {
      titulo: 'Informe mensual',
      encabezado: 'Sede de prueba · noviembre de 2026',
      leyenda: LEYENDA_DATOS_PERSONALES,
      bloques: [
        { tipo: 'titulo', texto: 'Resumen' },
        { tipo: 'subtitulo', texto: 'AYN-0001' },
        { tipo: 'parrafo', texto: 'Atención con tildes: día, ñandú.' },
        { tipo: 'parrafo', texto: 'Texto secundario', suave: true },
        { tipo: 'pares', pares: [['Estado', 'Cerrado – Atendido']] },
        { tipo: 'tabla', encabezados: ['Referencia', 'Estado'], filas: [['AYN-0001', 'Cerrado']] },
        { tipo: 'separador' },
      ],
    };
    const pdf = await new PdfmakeAdapter().generar(doc);
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(paginas(pdf)).toBe(1);
  });

  it('pagina un documento largo', async () => {
    const filas = Array.from({ length: 200 }, (_, i) => [`AYN-${String(i).padStart(4, '0')}`, 'Cerrado']);
    const pdf = await new PdfmakeAdapter().generar({
      titulo: 'Largo',
      encabezado: 'x',
      leyenda: LEYENDA_DATOS_PERSONALES,
      bloques: [{ tipo: 'tabla', encabezados: ['Referencia', 'Estado'], filas }],
    });
    expect(paginas(pdf)).toBeGreaterThan(1);
  });
});
