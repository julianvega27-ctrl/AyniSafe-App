import { writeFileSync } from 'node:fs';
import { arch, cpus, platform, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { expect, test } from '@jest/globals';
import { Client } from 'pg';
import { crearArnes } from '../../test/integracion/arnes';
import { periodoQuincenal } from '../../src/modules/consultas/dominio/informe-sede';

const { validarUrlPruebas } = require('../modo-pruebas.cjs') as { validarUrlPruebas(value?: string): string };

/**
 * Tarea 5.6 de panel-admin-reportes-periodo: tamaño, tiempo y memoria de un informe de sede de N incidentes,
 * generado con el caso de uso real (`InformesSede.generar`: adaptadores Prisma y pdfmake) sobre una COPIA de
 * `ayni_safe_carga` cuyo nombre termina en `_test` (nunca sobre la base de carga original).
 *
 * Para tener exactamente N incidentes, en la copia se retiran (marca `retirada_en = 1999-01-01`) las
 * participaciones de la sede elegida en todos sus incidentes salvo los N primeros por registro; al terminar
 * se restituyen. No se guarda el informe: solo se mide su generacion.
 *
 * Ejecucion (sin el globalSetup de integracion, que vacia el esquema):
 *   AYNI_TEST_MODE=unidad TEST_DATABASE_URL=postgresql://…/ayni_safe_carga_informes_test \
 *     MEDICION_SALIDA=../../docs/validacion/medicion-informe-sede.json (opcional) \
 *     node --expose-gc --experimental-vm-modules node_modules/jest/bin/jest.js --testMatch "<rootDir>/scripts/medicion/informe-sede.medicion.ts" --runInBand
 */

const TAMANOS = (process.env.MEDICION_TAMANOS ?? '100,500,1000,2000').split(',').map(Number);
const MARCA = '1999-01-01T00:00:00Z';
const MB = 1024 * 1024;

test('tamaño, tiempo y memoria del informe de sede por cantidad de incidentes', async () => {
  const url = validarUrlPruebas(process.env.TEST_DATABASE_URL);
  if (!new URL(url).pathname.includes('carga')) throw new Error('La medicion se hace sobre una copia de ayni_safe_carga.');
  const sql = new Client({ connectionString: url });
  await sql.connect();
  const arnes = crearArnes();
  const informes = arnes.informes!;
  const periodo = periodoQuincenal('2026-12', 1);
  const resultados: Record<string, unknown>[] = [];
  try {
    // La sede con mas incidentes abiertos al final del periodo.
    const { rows: [sede] } = await sql.query<{ sede_id: string; n: string }>(
      `SELECT p.sede_id, count(DISTINCT i.id) AS n FROM incidentes i
         JOIN participaciones_incidente p ON p.incidente_id = i.id AND (p.retirada_en IS NULL OR p.retirada_en = $1)
        WHERE i.registrado_en < $2 GROUP BY 1 ORDER BY 2 DESC LIMIT 1`,
      [MARCA, periodo.fin],
    );
    const sedeId = sede!.sede_id;
    for (const n of TAMANOS) {
      if (n > Number(sede!.n)) throw new Error(`La sede solo tiene ${sede!.n} incidentes.`);
      await sql.query(`UPDATE participaciones_incidente SET retirada_en = NULL, causa_retiro = NULL WHERE sede_id = $1 AND retirada_en = $2`, [sedeId, MARCA]);
      await sql.query(
        `UPDATE participaciones_incidente p SET retirada_en = $2, causa_retiro = 'reclasificacion'
          WHERE p.sede_id = $1 AND p.retirada_en IS NULL AND p.incidente_id NOT IN (
            SELECT i.id FROM incidentes i JOIN participaciones_incidente q ON q.incidente_id = i.id AND q.sede_id = $1 AND q.retirada_en IS NULL
             WHERE i.registrado_en < $3 ORDER BY i.registrado_en, i.id LIMIT $4)`,
        [sedeId, MARCA, periodo.fin, n],
      );
      // Una pasada de calentamiento (conexiones, fuentes y pdfmake) y la medida.
      await informes.generar(sedeId, periodo, 'operador');
      (globalThis as { gc?: () => void }).gc?.();
      const base = process.memoryUsage();
      let picoRss = base.rss;
      let picoHeap = base.heapUsed;
      const muestreo = setInterval(() => {
        const m = process.memoryUsage();
        picoRss = Math.max(picoRss, m.rss);
        picoHeap = Math.max(picoHeap, m.heapUsed);
      }, 10);
      const t0 = performance.now();
      // Todas las partes (hasta 2 000 incidentes cada una), como en la pasada mensual.
      const g = await informes.generar(sedeId, periodo, 'operador');
      const pdf = Buffer.concat(g.partes.map((p) => p.bytes));
      const ms = performance.now() - t0;
      clearInterval(muestreo);
      const fin = process.memoryUsage();
      picoRss = Math.max(picoRss, fin.rss);
      picoHeap = Math.max(picoHeap, fin.heapUsed);
      const r = {
        incidentesSeleccionados: n,
        casosEnElInforme: g.casos,
        partes: g.total,
        kbPorParte: g.partes.map((p) => Math.round(p.bytes.length / 1024)),
        bytes: pdf.length,
        kb: Math.round(pdf.length / 1024),
        kbPorIncidente: Math.round((pdf.length / 1024 / n) * 100) / 100,
        segundos: Math.round(ms / 10) / 100,
        heapBaseMb: Math.round(base.heapUsed / MB),
        heapPicoMb: Math.round(picoHeap / MB),
        heapIncrementoMb: Math.round((picoHeap - base.heapUsed) / MB),
        rssPicoMb: Math.round(picoRss / MB),
      };
      resultados.push(r);
      console.log(JSON.stringify(r));
      for (const p of g.partes) expect(p.bytes.subarray(0, 5).toString()).toBe('%PDF-');
    }
  } finally {
    await sql.query(`UPDATE participaciones_incidente SET retirada_en = NULL, causa_retiro = NULL WHERE retirada_en = $1`, [MARCA]);
    await sql.end();
  }
  const informe = {
    fecha: new Date().toISOString(),
    entorno: { node: process.version, plataforma: `${platform()} ${arch()}`, cpu: cpus()[0]?.model, nucleos: cpus().length, memoriaGb: Math.round(totalmem() / 1024 ** 3) },
    base: 'copia de ayni_safe_carga (ayni_safe_carga_informes_test)',
    periodo: { tipo: periodo.tipo, desde: periodo.desde, hasta: periodo.hasta },
    gcExpuesto: typeof (globalThis as { gc?: unknown }).gc === 'function',
    resultados,
  };
  if (process.env.MEDICION_SALIDA) writeFileSync(process.env.MEDICION_SALIDA, `${JSON.stringify(informe, null, 2)}\n`);
}, 1_800_000);
