import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { CLAVE, crearArnes, ingresarInstitucional, limpiarBd, ORIGEN_WEB_PRUEBA, RUTA_LOGIN, RUTA_REGISTRO } from './arnes';
import { PrismaMedicionAsistenteAdapter } from '../../src/modules/reportes/infraestructura/prisma-medicion-asistente.adapter';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, PUNTO_DIS01, registrarIncidente } from './fixtures-enrutamiento';

/**
 * RF62 (cambio asistente-redaccion-reporte): campo `categoriaSugerida` del envio. Se guarda solo para
 * medir; no cambia la categoria, la prioridad ni el enrutamiento, y no se devuelve en ninguna lectura.
 */
const arnes = crearArnes({ enrutar: true });
const { app, prisma, procesador } = arnes;
const RUTA = '/api/v1/incidentes';

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

async function ciudadano(): Promise<string> {
  const correo = `c-${randomUUID().slice(0, 8)}@ejemplo.com`;
  await request(app).post(RUTA_REGISTRO).send({ nombre: 'Rosa', correo, contrasena: CLAVE });
  return (await request(app).post(RUTA_LOGIN).send({ correo, contrasena: CLAVE })).body.token as string;
}

function cuerpo(extra: Record<string, unknown> = {}) {
  return {
    categoriaId: 'asalto',
    descripcion: 'Me asaltaron dos personas en la esquina',
    ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60_000).toISOString() },
    punto: PUNTO_DIS01,
    ...extra,
  };
}

const enviar = (datos: unknown, token?: string, clave = randomUUID()) => {
  let r = request(app).post(RUTA).set('Content-Type', 'application/json').set('Idempotency-Key', clave);
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  return r.send(JSON.stringify(datos));
};

async function procesar() {
  await procesador.esperarReposo();
  for (let i = 0; i < 5 && (await procesador.procesarPendientes()) > 0; i++);
}

describe('categoriaSugerida en el envio (RF62)', () => {
  it('con cuenta se guarda sin cambiar categoria, prioridad ni enrutamiento', async () => {
    await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['asalto', 'robo'] });
    const t = await ciudadano();
    const con = await enviar(cuerpo({ categoriaSugerida: 'robo' }), t);
    const sin = await enviar(cuerpo(), t);
    expect(con.status).toBe(201);
    expect(sin.status).toBe(201);
    await procesar();
    const [a, b] = await Promise.all(
      [con.body.referencia, sin.body.referencia].map((referencia: string) => prisma.incidente.findUniqueOrThrow({ where: { referencia } })),
    );
    const envA = await prisma.envioIncidente.findUniqueOrThrow({ where: { incidenteId: a!.id } });
    const envB = await prisma.envioIncidente.findUniqueOrThrow({ where: { incidenteId: b!.id } });
    expect(envA).toMatchObject({ categoriaId: 'asalto', categoriaSugerida: 'robo' });
    expect(envB).toMatchObject({ categoriaId: 'asalto', categoriaSugerida: null });
    // Misma prioridad y mismas participaciones que sin sugerencia.
    const quitarId = (o: Record<string, unknown>) => {
      const { id: _id, referencia: _r, registradoEn: _re, ...resto } = o;
      return resto;
    };
    expect(quitarId(a as unknown as Record<string, unknown>)).toEqual(quitarId(b as unknown as Record<string, unknown>));
    const participaciones = async (id: string) =>
      (await prisma.participacionIncidente.findMany({ where: { incidenteId: id } })).map((p) => [p.institucion, p.papel].join(':')).sort();
    expect(await participaciones(a!.id)).toEqual(await participaciones(b!.id));
    // El comprobante no la menciona.
    expect(JSON.stringify(con.body)).not.toContain('categoriaSugerida');
  });

  it('acepta una categoria sugerida desactivada despues de la sugerencia', async () => {
    await prisma.$executeRawUnsafe("UPDATE categorias SET activa = FALSE WHERE id = 'robo'");
    const r = await enviar(cuerpo({ categoriaSugerida: 'robo' }), await ciudadano());
    expect(r.status).toBe(201);
  });

  it('400 si la categoria sugerida no existe o no es texto', async () => {
    const t = await ciudadano();
    for (const valor of ['hurto', 12, { id: 'robo' }]) {
      const r = await enviar(cuerpo({ categoriaSugerida: valor }), t);
      expect(r.status).toBe(400);
      expect(r.body.error.fields.categoriaSugerida).toBeDefined();
    }
    expect(await prisma.incidente.count()).toBe(0);
  });

  it('400 para un invitado que envia categoria sugerida', async () => {
    const r = await enviar(cuerpo({ telefonoContacto: '987654321', categoriaSugerida: 'robo' }));
    expect(r.status).toBe(400);
    expect(r.body.error.fields.categoriaSugerida).toBeDefined();
    expect(await prisma.incidente.count()).toBe(0);
  });

  it('409 si se reintenta con la misma clave cambiando solo la categoria sugerida', async () => {
    const t = await ciudadano();
    const clave = randomUUID();
    const original = cuerpo({ categoriaSugerida: 'robo' });
    expect((await enviar(original, t, clave)).status).toBe(201);
    expect((await enviar(original, t, clave)).status).toBe(200);
    const r = await enviar({ ...original, categoriaSugerida: 'agresion' }, t, clave);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('null equivale a no enviarla', async () => {
    const r = await enviar(cuerpo({ categoriaSugerida: null }), await ciudadano());
    expect(r.status).toBe(201);
    expect((await prisma.envioIncidente.findFirstOrThrow()).categoriaSugerida).toBeNull();
  });
});

describe('categoriaSugerida no visible (RF62)', () => {
  it('no aparece en el seguimiento ciudadano, la bandeja, el detalle del operador ni la lista del administrador', async () => {
    const sede = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['asalto', 'robo'] });
    const t = await ciudadano();
    const r = await enviar(cuerpo({ categoriaSugerida: 'robo' }), t);
    expect(r.status).toBe(201);
    await registrarIncidente(app, prisma);
    await procesar();
    const inc = await prisma.incidente.findUniqueOrThrow({ where: { referencia: r.body.referencia } });

    const respuestas: unknown[] = [];
    const autor = (ruta: string) => request(app).get(ruta).set('Authorization', `Bearer ${t}`);
    respuestas.push((await autor('/api/v1/ciudadano/incidentes')).body);
    respuestas.push((await autor(`/api/v1/ciudadano/incidentes/${r.body.referencia}`)).body);

    const cookie = await cookieInstitucional(app, sede.operadores[0]!.correo);
    const comoOperador = (ruta: string) => request(app).get(ruta).set({ Cookie: cookie, Origin: ORIGEN_WEB_PRUEBA });
    const bandeja = await comoOperador('/api/v1/operador/incidentes');
    expect(bandeja.status).toBe(200);
    respuestas.push(bandeja.body);
    const detalle = await comoOperador(`/api/v1/operador/incidentes/${inc.id}`);
    expect(detalle.status).toBe(200);
    respuestas.push(detalle.body);

    const admin = await ingresarInstitucional(app, prisma, 'administrador');
    const lista = await request(app).get('/api/v1/panel/admin/incidentes').set({ Cookie: admin.cookie, Origin: ORIGEN_WEB_PRUEBA });
    expect(lista.status).toBe(200);
    respuestas.push(lista.body);

    for (const cuerpoRespuesta of respuestas) {
      const texto = JSON.stringify(cuerpoRespuesta);
      expect(texto).not.toContain('categoriaSugerida');
      expect(texto).not.toContain('categoria_sugerida');
      expect(texto).not.toContain('sugerid');
    }
  });

  it('la medicion agregada solo devuelve cantidades y porcentajes por categoria (EQ-22)', async () => {
    await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['asalto', 'robo'] });
    const t = await ciudadano();
    const referencias: string[] = [];
    // acierto (asalto/asalto), sugerida rechazada (robo -> asalto), corregida por el operador, sin verificar y sin sugerencia.
    for (const extra of [{ categoriaSugerida: 'asalto' }, { categoriaSugerida: 'robo' }, { categoriaSugerida: 'robo' }, { categoriaSugerida: 'robo' }, {}]) {
      const r = await enviar(cuerpo(extra), t);
      expect(r.status).toBe(201);
      referencias.push(r.body.referencia as string);
    }
    await procesar();
    const ids = await Promise.all(referencias.map(async (referencia) => (await prisma.incidente.findUniqueOrThrow({ where: { referencia } })).id));
    for (const id of [ids[0], ids[1], ids[2], ids[4]]) {
      await prisma.$executeRawUnsafe(`UPDATE incidentes SET verificacion = 'VERIFICADO' WHERE id = '${id}'::uuid`);
    }
    // Correccion del operador (RF11): la categoria vigente vive en el enrutamiento.
    await prisma.$executeRawUnsafe(`UPDATE enrutamientos_incidente SET categoria_id = 'robo' WHERE incidente_id = '${ids[2]}'::uuid`);

    const m = await new PrismaMedicionAsistenteAdapter(prisma).medir();
    expect(m).toMatchObject({ total: 3, coincideVigente: 2, coincideEnviada: 1, corregidasPorOperador: 1, porcentajeVigente: 66.7, porcentajeEnviada: 33.3 });
    expect(m.porCategoria.map((c) => [c.categoria, c.total])).toEqual([['Asalto', 1], ['Robo', 2]].map(([n, k]) => [expect.stringMatching(new RegExp(`^${n as string}`, 'i')), k]));
    const salida = JSON.stringify(m);
    for (const prohibido of [...referencias, ...ids, t, 'INC-', 'asalto"', 'robo"']) expect(salida).not.toContain(prohibido);
    expect(salida).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(salida).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i);
    // Solo lectura: la medicion no deja filas nuevas ni cambia los envios.
    expect(await prisma.envioIncidente.count({ where: { categoriaSugerida: { not: null } } })).toBe(4);
  });

  it('en el codigo solo el registro, la conservacion y la medicion agregada usan la columna', () => {
    const raiz = resolve(__dirname, '../../src');
    const permitidos = new Set([
      'modules/reportes/dominio/envio.ts',
      'modules/reportes/infraestructura/prisma-envios.adapter.ts',
      'modules/reportes/infraestructura/prisma-medicion-asistente.adapter.ts',
      'modules/reportes/presentacion/sugerencia.routes.ts',
    ]);
    const usos: string[] = [];
    const recorrer = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const p = join(dir, n);
        if (statSync(p).isDirectory()) {
          if (n !== 'generated') recorrer(p);
        } else if (p.endsWith('.ts') && /categoriaSugerida|categoria_sugerida/.test(readFileSync(p, 'utf8'))) {
          usos.push(relative(raiz, p).replace(/\\/g, '/'));
        }
      }
    };
    recorrer(raiz);
    expect(usos.filter((u) => !permitidos.has(u))).toEqual([]);
    // Toda lectura de envios con Prisma elige columnas: ninguna devuelve la fila completa.
    const adaptador = readFileSync(join(raiz, 'modules/reportes/infraestructura/prisma-envios.adapter.ts'), 'utf8');
    const lecturas = adaptador.split('envioIncidente.find').slice(1);
    expect(lecturas.length).toBeGreaterThan(0);
    for (const l of lecturas) expect(l.slice(0, 1500)).toMatch(/select:/);
  });
});
