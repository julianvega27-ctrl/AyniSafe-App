import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { cargarConfigAsistente } from '../src/config/entorno';
import { ProveedorAsistenteError } from '../src/modules/reportes/aplicacion/puertos/asistente.port';
import { validarSalidaModelo } from '../src/modules/reportes/dominio/sugerencia';
import { GeminiAsistenteAdapter, VERSION_INSTRUCCIONES } from '../src/modules/reportes/infraestructura/gemini-asistente.adapter';

/**
 * EQ-22 (tarea 4.2 de asistente-redaccion-reporte): evalua el proveedor real con el conjunto de textos
 * ficticios de `test/fixtures/asistente/`. Fuera de la CI y solo en local (ADR-012, opcion D): exige
 * `ASISTENTE_API_KEY` y `ASISTENTE_MODELO` en `apps/api/.env` y se niega con NODE_ENV=production.
 * No usa la base de datos. Imprime un resumen Markdown; con un argumento, tambien lo guarda en ese archivo.
 * La pausa entre solicitudes (`ASISTENTE_EVAL_PAUSA_MS`, 7000 por defecto) respeta el limite por minuto
 * del nivel gratuito.
 */
interface Caso {
  readonly id: string;
  readonly tipo: 'claro' | 'grave' | 'ambiguo';
  readonly categoria: string;
  readonly peligroInmediato: boolean;
  readonly texto: string;
}
interface Conjunto {
  readonly version: string;
  readonly catalogo: readonly { readonly id: string; readonly nombre: string }[];
  readonly casos: readonly Caso[];
}
type Resultado =
  | { readonly caso: Caso; readonly tipo: 'sugerencia'; readonly categoria: string; readonly peligro: boolean; readonly ms: number }
  | { readonly caso: Caso; readonly tipo: 'sin-sugerencia' | 'fallo'; readonly detalle: string; readonly ms: number };

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)} %` : 'n/a');
const percentil = (xs: number[], p: number) => {
  const o = [...xs].sort((a, b) => a - b);
  return o.length ? Math.round(o[Math.min(o.length - 1, Math.ceil((p / 100) * o.length) - 1)]!) : 0;
};

async function main(): Promise<void> {
  const nodeEnv = (process.env.NODE_ENV ?? 'development') as 'development' | 'test' | 'production';
  if (nodeEnv === 'production') throw new Error('La evaluacion solo se ejecuta en local (ADR-012, opcion D).');
  const config = cargarConfigAsistente(process.env, nodeEnv);
  if (!config.clave || !config.modelo) throw new Error('Define ASISTENTE_API_KEY y ASISTENTE_MODELO en apps/api/.env.');
  const pausaMs = Number(process.env.ASISTENTE_EVAL_PAUSA_MS ?? 7000);
  const conjunto = JSON.parse(readFileSync(resolve(__dirname, '../test/fixtures/asistente/conjunto-evaluacion.json'), 'utf8')) as Conjunto;
  const activas = new Set(conjunto.catalogo.map((c) => c.id));
  const adaptador = new GeminiAsistenteAdapter({ clave: config.clave, modelo: config.modelo, urlBase: config.urlBase });

  const resultados: Resultado[] = [];
  for (const [i, caso] of conjunto.casos.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, pausaMs));
    const control = new AbortController();
    const espera = setTimeout(() => control.abort(), config.timeoutMs);
    const inicio = performance.now();
    try {
      const salida = await adaptador.sugerir(caso.texto, conjunto.catalogo, control.signal);
      const ms = performance.now() - inicio;
      const s = validarSalidaModelo(salida, activas);
      resultados.push(s ? { caso, tipo: 'sugerencia', categoria: s.categoriaId, peligro: s.peligroInmediato, ms } : { caso, tipo: 'sin-sugerencia', detalle: 'salida fuera del esquema', ms });
    } catch (e) {
      const detalle = e instanceof ProveedorAsistenteError ? e.codigo : 'error inesperado';
      resultados.push({ caso, tipo: 'fallo', detalle, ms: performance.now() - inicio });
    } finally {
      clearTimeout(espera);
    }
    process.stderr.write(`${i + 1}/${conjunto.casos.length} ${caso.id}\n`);
  }

  const total = resultados.length;
  const aciertos = resultados.filter((r) => r.tipo === 'sugerencia' && r.categoria === r.caso.categoria).length;
  const graves = resultados.filter((r) => r.caso.peligroInmediato);
  const gravesDetectados = graves.filter((r) => r.tipo === 'sugerencia' && r.peligro).length;
  const noGraves = resultados.filter((r) => !r.caso.peligroInmediato && r.tipo === 'sugerencia');
  const falsosPeligro = noGraves.filter((r) => r.tipo === 'sugerencia' && r.peligro).length;
  const duraciones = resultados.filter((r) => r.tipo !== 'fallo').map((r) => r.ms);
  const porTipo = (['claro', 'grave', 'ambiguo'] as const).map((t) => {
    const del = resultados.filter((r) => r.caso.tipo === t);
    return `| ${t} | ${del.length} | ${pct(del.filter((r) => r.tipo === 'sugerencia' && r.categoria === r.caso.categoria).length, del.length)} |`;
  });
  const errores = resultados
    .filter((r) => r.tipo !== 'sugerencia' || r.categoria !== r.caso.categoria)
    .map((r) => `| ${r.caso.id} | ${r.caso.categoria} | ${r.tipo === 'sugerencia' ? r.categoria : `${r.tipo} (${r.detalle})`} |`);

  const informe = [
    `## Ejecucion del ${new Date().toISOString()}`,
    '',
    `- Conjunto: \`${conjunto.version}\` (${total} textos ficticios). Instrucciones: \`${VERSION_INSTRUCCIONES}\`. Modelo: \`${config.modelo}\`.`,
    `- Comando: \`npm run asistente:evaluar\` (pausa ${pausaMs} ms, espera maxima ${config.timeoutMs} ms).`,
    '',
    '| Medida | Resultado |',
    '| --- | --- |',
    `| Categoria igual a la etiqueta (EQ-22) | ${aciertos}/${total} (${pct(aciertos, total)}) |`,
    `| Con sugerencia valida | ${resultados.filter((r) => r.tipo === 'sugerencia').length}/${total} |`,
    `| Sin sugerencia (fuera del esquema) | ${resultados.filter((r) => r.tipo === 'sin-sugerencia').length} |`,
    `| Fallos del proveedor | ${resultados.filter((r) => r.tipo === 'fallo').length} |`,
    `| Peligro inmediato detectado en casos graves | ${gravesDetectados}/${graves.length} (${pct(gravesDetectados, graves.length)}) |`,
    `| Peligro marcado en casos no graves | ${falsosPeligro}/${noGraves.length} |`,
    `| Duracion p50 / p95 | ${percentil(duraciones, 50)} ms / ${percentil(duraciones, 95)} ms |`,
    '',
    '| Tipo de caso | Casos | Acierto |',
    '| --- | --- | --- |',
    ...porTipo,
    '',
    errores.length ? '| Caso | Etiqueta | Obtenido |\n| --- | --- | --- |' : 'Sin desaciertos.',
    ...errores,
    '',
  ].join('\n');
  process.stdout.write(informe);
  const [salida] = process.argv.slice(2);
  if (salida) writeFileSync(salida, informe, 'utf8');
}

main().catch((e: unknown) => {
  process.stderr.write(`No se pudo evaluar: ${e instanceof Error ? e.message : 'error desconocido'}\n`);
  process.exitCode = 1;
});
