import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { TEXTO_MAX, TEXTO_MIN } from '../../src/modules/reportes/dominio/sugerencia';

/**
 * Tarea 4.2 (asistente-redaccion-reporte): integridad del conjunto de evaluacion de EQ-22. La ejecucion
 * contra el proveedor real queda fuera de la CI (`npm run asistente:evaluar`).
 */
const conjunto = JSON.parse(readFileSync(resolve(__dirname, '../fixtures/asistente/conjunto-evaluacion.json'), 'utf8')) as {
  catalogo: { id: string; nombre: string }[];
  casos: { id: string; tipo: string; categoria: string; peligroInmediato: boolean; texto: string }[];
};

function catalogoDeLaMigracion(): Map<string, string> {
  const dir = resolve(__dirname, '../../prisma/migrations');
  const carpeta = readdirSync(dir).find((n) => n.endsWith('_organizacion_institucional'))!;
  const sql = readFileSync(resolve(dir, carpeta, 'migration.sql'), 'utf8');
  const bloque = /INSERT INTO categorias \(id, nombre, orden\) VALUES([\s\S]*?);/.exec(sql)![1]!;
  return new Map([...bloque.matchAll(/\('([^']+)', '([^']+)', \d+\)/g)].map((m) => [m[1]!, m[2]!]));
}

describe('conjunto de evaluacion del asistente', () => {
  it('su catalogo es el de la base', () => {
    expect(new Map(conjunto.catalogo.map((c) => [c.id, c.nombre]))).toEqual(catalogoDeLaMigracion());
  });

  it('48 textos: 3 por categoria, ids unicos, con casos graves y ambiguos, dentro de los limites de la API', () => {
    expect(conjunto.casos).toHaveLength(48);
    expect(new Set(conjunto.casos.map((c) => c.id)).size).toBe(48);
    for (const { id } of conjunto.catalogo) expect(conjunto.casos.filter((c) => c.categoria === id)).toHaveLength(3);
    expect(conjunto.casos.filter((c) => c.tipo === 'grave').length).toBeGreaterThanOrEqual(10);
    expect(conjunto.casos.filter((c) => c.tipo === 'ambiguo').length).toBeGreaterThanOrEqual(10);
    for (const c of conjunto.casos) {
      expect(['claro', 'grave', 'ambiguo']).toContain(c.tipo);
      expect(c.peligroInmediato).toBe(c.tipo === 'grave');
      expect(c.texto.trim().length).toBeGreaterThanOrEqual(TEXTO_MIN);
      expect(c.texto.trim().length).toBeLessThanOrEqual(TEXTO_MAX);
    }
  });

  it('solo datos ficticios: sin telefonos, correos ni documentos', () => {
    for (const c of conjunto.casos) {
      expect(c.texto).not.toMatch(/\d{6,}/);
      expect(c.texto).not.toMatch(/@/);
    }
  });
});
