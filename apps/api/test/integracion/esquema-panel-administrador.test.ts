import 'dotenv/config';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';

// Consolidacion 11 (design.md D1): tablas del panel del administrador y sus restricciones.
const url = process.env.TEST_DATABASE_URL;
let bd: Client;

async function codigoDeError(consulta: Promise<unknown>): Promise<string | undefined> {
  try {
    await consulta;
    return undefined;
  } catch (e) {
    return (e as { code?: string }).code;
  }
}

const MOTIVO = 'Motivo suficiente para el cambio';

beforeAll(async () => {
  if (!url) throw new Error('Falta TEST_DATABASE_URL (ver README de la API).');
  bd = new Client({ connectionString: url });
  await bd.connect();
});

afterAll(async () => {
  await bd?.end();
});

beforeEach(async () => {
  await bd.query("DELETE FROM parametros_alertas WHERE version <> 'alertas-v1'");
  await bd.query("DELETE FROM parametros_duplicados WHERE version <> 'dup-2026-11-29'");
  await bd.query('TRUNCATE historial_categorias, historial_contactos, contactos_emergencia');
  await bd.query('TRUNCATE envios_correo, tokens_cuenta, sesiones, usuarios, ventanas_intentos CASCADE');
});

describe('parametros_alertas', () => {
  it('la version inicial es 1.000 m y 24 h', async () => {
    const r = await bd.query('SELECT version, radio_m, antiguedad_h FROM parametros_alertas ORDER BY vigente_desde DESC LIMIT 1');
    expect(r.rows[0]).toEqual({ version: 'alertas-v1', radio_m: 1000, antiguedad_h: 24 });
  });

  it.each([
    [50, 24],
    [10001, 24],
    [1000, 0],
    [1000, 25],
  ])('rechaza radio %i o antiguedad %i fuera de rango', async (radio, antiguedad) => {
    const codigo = await codigoDeError(
      bd.query(
        `INSERT INTO parametros_alertas (version, radio_m, antiguedad_h, vigente_desde, motivo) VALUES ('alertas-x', $1, $2, now(), $3)`,
        [radio, antiguedad, MOTIVO],
      ),
    );
    expect(codigo).toBe('23514');
  });
});

describe('parametros_duplicados con los limites del administrador', () => {
  it.each([
    [50, 120],
    [1001, 120],
    [300, 20],
    [300, 361],
  ])('rechaza %i m o %i min', async (distancia, ventana) => {
    const codigo = await codigoDeError(
      bd.query(
        `INSERT INTO parametros_duplicados (version, misma_categoria, distancia_m, ventana_min, vigente_desde, motivo)
         VALUES ('dup-x', TRUE, $1, $2, now(), $3)`,
        [distancia, ventana, MOTIVO],
      ),
    );
    expect(codigo).toBe('23514');
  });

  it('admite los extremos 100 m y 360 min', async () => {
    await bd.query(
      `INSERT INTO parametros_duplicados (version, misma_categoria, distancia_m, ventana_min, vigente_desde, motivo)
       VALUES ('dup-x', TRUE, 100, 360, now(), $1)`,
      [MOTIVO],
    );
  });
});

describe('contactos_emergencia', () => {
  const actor = '00000000-0000-4000-8000-000000000001';
  const insertar = (numero: string, institucion = 'pnp', distrito: string | null = null) =>
    bd.query(
      `INSERT INTO contactos_emergencia (institucion, nombre, numero, distrito_id, fuente, verificado_en, actor_usuario_id)
       VALUES ($1, 'Central PNP', $2, $3, 'Directorio oficial', '2026-11-28', $4) RETURNING id`,
      [institucion, numero, distrito, actor],
    );

  it('admite un contacto general y uno por distrito', async () => {
    await insertar('105');
    await insertar('+51066312345', 'serenazgo', 'DIS-02');
  });

  it.each([['10'], ['10a5'], ['1234567890123456']])('rechaza el numero %s', async (numero) => {
    expect(await codigoDeError(insertar(numero))).toBe('23514');
  });

  it('rechaza una institucion fuera del catalogo', async () => {
    expect(await codigoDeError(insertar('105', 'ejercito'))).toBe('23514');
  });

  it('un contacto con historial no se puede borrar', async () => {
    const { rows } = await insertar('105');
    await bd.query(`INSERT INTO historial_contactos (contacto_id, accion, actor_usuario_id) VALUES ($1, 'crear', $2)`, [rows[0].id, actor]);
    // ON DELETE RESTRICT: segun la version de PostgreSQL responde 23001 (restrict_violation) o 23503 (foreign_key_violation).
    expect(['23001', '23503']).toContain(await codigoDeError(bd.query('DELETE FROM contactos_emergencia WHERE id = $1', [rows[0].id])));
    expect((await bd.query('SELECT 1 FROM contactos_emergencia WHERE id = $1', [rows[0].id])).rowCount).toBe(1);
  });
});

describe('historiales', () => {
  it('historial_categorias exige una categoria existente y motivo', async () => {
    const actor = '00000000-0000-4000-8000-000000000001';
    expect(
      await codigoDeError(
        bd.query(`INSERT INTO historial_categorias (categoria_id, activa, motivo, actor_usuario_id) VALUES ('no-existe', FALSE, $1, $2)`, [MOTIVO, actor]),
      ),
    ).toBe('23503');
    expect(
      await codigoDeError(
        bd.query(`INSERT INTO historial_categorias (categoria_id, activa, motivo, actor_usuario_id) VALUES ('robo', FALSE, 'corto', $1)`, [actor]),
      ),
    ).toBe('23514');
  });

  it('historial_estado_cuentas exige un cambio real de estado', async () => {
    const u = await bd.query<{ id: string }>(
      `INSERT INTO usuarios (nombre, correo_normalizado, password_hash, rol, estado, updated_at)
       VALUES ('Rosa', 'rosa@ejemplo.com', 'hash', 'ciudadano', 'activo', now()) RETURNING id`,
    );
    const codigo = await codigoDeError(
      bd.query(
        `INSERT INTO historial_estado_cuentas (usuario_id, estado_anterior, estado_nuevo, motivo, actor_usuario_id)
         VALUES ($1, 'activo', 'activo', $2, $1)`,
        [u.rows[0]!.id, MOTIVO],
      ),
    );
    expect(codigo).toBe('23514');
  });
});
