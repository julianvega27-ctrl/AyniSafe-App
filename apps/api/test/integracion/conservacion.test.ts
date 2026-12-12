import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { MARCA_MOTIVO } from '../../src/compartido/conservacion/plazos';
import type { EventoLog, Logger } from '../../src/compartido/logger';
import { conservacionDe } from '../../src/composicion';
import { PrismaConservacionOperaciones } from '../../src/modules/operaciones';
import { LimpiezaEvidencias } from '../../src/modules/reportes';
import { PrismaEvidenciasAdapter } from '../../src/modules/reportes/infraestructura/prisma-evidencias.adapter';
import { crearArnes, crearCuentaDePrueba, limpiarBd } from './arnes';
import { activarTerritorio, registrarIncidente } from './fixtures-enrutamiento';

/**
 * Consolidacion 10 (RF53, EQ-17): conservacion por plazos contra PostgreSQL, con reloj inyectado.
 * Un atendido con evaluacion y fotos, un descartado con fotos y publicacion retirada, y un duplicado
 * del atendido recorren 31 dias, 91 dias y 12 meses desde el cierre.
 */
const arnes = crearArnes({ enrutar: true });
const { app, prisma, procesador, almacenEvidencias } = arnes;
const DIA = 24 * 3600_000;

class LoggerMemoria implements Logger {
  eventos: EventoLog[] = [];
  registrar(e: EventoLog) {
    this.eventos.push(e);
  }
}

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

async function foto(incidenteId: string, ranura: number) {
  const id = randomUUID();
  const publicId = `aynisafe/${randomUUID()}`;
  await almacenEvidencias.subir(publicId, Buffer.from('x'), 'image/jpeg');
  await prisma.evidenciaIncidente.create({
    data: {
      id, incidenteId, ranura, publicId, proveedor: 'memoria', estado: 'disponible', tipoMedio: 'image/jpeg', bytes: 100, ancho: 10, alto: 10,
      sha256: 'a'.repeat(64), huellaCarga: 'b'.repeat(64), claveIdempotencia: randomUUID(), modalidad: 'invitado', confirmadaEn: new Date(),
    },
  });
  return { id, publicId };
}

/** Escenario completo. `cierre` es el instante de cierre del atendido y del descartado. */
async function escenario() {
  const op = await crearCuentaDePrueba(prisma, { rol: 'operador' });
  const ciudadano = await crearCuentaDePrueba(prisma, { rol: 'ciudadano' });
  const a = await registrarIncidente(app, prisma, { categoriaId: 'accidente-transito', descripcion: 'Choque con heridos en la avenida', heridos: 'si' });
  const b = await registrarIncidente(app, prisma, { descripcion: 'Me robaron la mochila en el paradero' });
  const c = await registrarIncidente(app, prisma, { descripcion: 'Otro robo de mochila en el paradero' });
  await procesador.esperarReposo();
  for (let i = 0; i < 5 && (await procesador.procesarPendientes()) > 0; i++);

  const cierre = new Date();
  await prisma.incidente.update({ where: { id: a.id }, data: { estado: 'CERRADO', resultado: 'ATENDIDO', resumenCiudadano: 'Se atendió a los heridos.', cerradoEn: cierre } });
  await prisma.incidente.update({ where: { id: b.id }, data: { estado: 'CERRADO', resultado: 'DESCARTADO', resumenCiudadano: 'No se encontró a nadie en el lugar.', cerradoEn: cierre } });
  await prisma.incidente.update({ where: { id: c.id }, data: { principalId: a.id } });

  const fotosA = [await foto(a.id, 1), await foto(a.id, 2)];
  const fotoB = await foto(b.id, 1);
  await prisma.accesoEvidencia.create({ data: { evidenciaId: fotosA[0]!.id, usuarioId: op.id, rol: 'operador' } });
  await prisma.accesoEvaluacion.create({ data: { incidenteId: a.id, usuarioId: op.id, version: 1 } });
  await prisma.accesoContacto.create({ data: { incidenteId: b.id, usuarioId: op.id, modalidad: 'invitado' } });
  await prisma.historialIncidente.create({
    data: { incidenteId: b.id, accion: 'verificacion', actorTipo: 'operador', actorUsuarioId: op.id, institucion: 'pnp', valorAnterior: 'SIN_VERIFICAR', valorNuevo: 'NO_VERIFICADO', motivo: 'El vecino Juan dice que fue una broma' },
  });
  const ocurrido = new Date(cierre.getTime() - DIA);
  await prisma.publicacionIncidente.create({
    data: {
      incidenteId: b.id, estado: 'RETIRADA', institucion: 'pnp', categoriaId: 'robo', distritoId: 'DIS-01', latitud: 1, longitud: 1,
      ocurridoEn: ocurrido, venceEn: new Date(ocurrido.getTime() + 7 * DIA), retiradaEn: cierre, causaRetiro: 'CIERRE',
    },
  });
  for (const id of [a.id, b.id, c.id]) {
    await prisma.hechoAnalisis.create({ data: { incidenteId: id, categoriaId: 'robo', latitud: 1, longitud: 1, ocurridoEn: ocurrido, abierto: false, vinculado: id === c.id } });
  }
  const [menor, mayor] = [a.id, c.id].sort();
  await prisma.sugerenciaDuplicado.create({ data: { incidenteMenor: menor!, incidenteMayor: mayor!, distanciaM: 10, diferenciaMin: 5, versionParametros: 'dup-2026-11-29' } });
  await prisma.aviso.create({
    data: { usuarioId: ciudadano.id, tipo: 'AUTOR_ESTADO', clave: `estado:${randomUUID()}`, incidenteId: a.id, titulo: 'Tu reporte cambió', mensaje: 'Se cerró.', eventoId: randomUUID(), venceEn: new Date(cierre.getTime() + 90 * DIA) },
  });
  // Un evento del atendido con una entrega fallida: solo el expediente lo elimina.
  const fallido = randomUUID();
  await prisma.evento.create({ data: { id: fallido, tipo: 'HechoIncidente', version: 1, agregadoId: a.id, carga: { incidenteId: a.id } } });
  await prisma.entregaEvento.create({ data: { eventoId: fallido, consumidor: 'prueba', estado: 'fallida', intentos: 5, ultimoError: 'X' } });
  return { a, b, c, cierre, fotosA, fotoB, op };
}

function relojDesde(inicio: Date) {
  let t = inicio;
  return { ahora: () => t, ir: (d: Date) => (t = d), avanzar: (ms: number) => (t = new Date(t.getTime() + ms)) };
}

/** Filas que aun mencionan al incidente en cada tabla de los cinco modulos. */
async function filasDe(id: string): Promise<Record<string, number>> {
  const tablas: [string, string][] = [
    ['incidentes', 'id'], ['envios_incidente', 'incidente_id'], ['solicitudes_envio', 'incidente_id'], ['evaluaciones_incidente', 'incidente_id'],
    ['versiones_evaluacion', 'incidente_id'], ['accesos_evaluacion', 'incidente_id'], ['evidencias_incidente', 'incidente_id'],
    ['permisos_evidencia', 'incidente_id'], ['accesos_contacto', 'incidente_id'], ['historial_incidente', 'incidente_id'],
    ['asignaciones_incidente', 'incidente_id'], ['participaciones_incidente', 'incidente_id'], ['enrutamientos_incidente', 'incidente_id'],
    ['cambios_enrutamiento', 'incidente_id'], ['publicaciones_incidente', 'incidente_id'], ['hechos_analisis', 'incidente_id'],
    ['avisos', 'incidente_id'], ['eventos', 'agregado_id'],
  ];
  const r: Record<string, number> = {};
  for (const [t, col] of tablas) {
    const [f] = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM ${t} WHERE ${col} = $1::uuid`, id);
    r[t] = Number(f!.n);
  }
  const [s] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM sugerencias_duplicado WHERE incidente_menor = ${id}::uuid OR incidente_mayor = ${id}::uuid`;
  r.sugerencias_duplicado = Number(s!.n);
  return r;
}

describe('Conservacion por plazos (EQ-17)', () => {
  it('31 dias, 91 dias y 12 meses: bloqueo y eliminacion por modulo, idempotente y sin datos en el log', async () => {
    const { a, b, c, cierre, fotosA, fotoB } = await escenario();
    // RF62: el descartado y el atendido llevan una categoria sugerida aplicada.
    await prisma.envioIncidente.update({ where: { incidenteId: b.id }, data: { categoriaSugerida: 'asalto' } });
    await prisma.envioIncidente.update({ where: { incidenteId: a.id }, data: { categoriaSugerida: 'accidente-transito' } });
    const reloj = relojDesde(new Date(cierre.getTime() + 31 * DIA));
    const logger = new LoggerMemoria();
    const conservacion = conservacionDe(prisma, logger, reloj.ahora);
    const limpieza = new LimpiezaEvidencias({ evidencias: new PrismaEvidenciasAdapter(prisma), almacen: almacenEvidencias, ahora: reloj.ahora });

    // --- 31 dias ---------------------------------------------------------------------------------
    const r1 = await conservacion.pasada();
    expect(r1.completadas).toMatchObject({ analisis: 3, sanitario: 3, fotos: 1, descartado: 1, expediente: 0 });
    expect(r1.reintentos).toBe(0);

    // Atendido: sin evaluacion ni respuestas SAMU, con su descripcion, fotos y auditoria.
    const envA = await prisma.envioIncidente.findUniqueOrThrow({ where: { incidenteId: a.id } });
    expect(envA).toMatchObject({ heridos: null, atencionMedica: null, contenidoEliminadoEn: null });
    expect(envA.descripcion).toBe('Choque con heridos en la avenida');
    expect(await prisma.evaluacionIncidente.count({ where: { incidenteId: a.id } })).toBe(0);
    expect(await prisma.versionEvaluacion.count({ where: { incidenteId: a.id } })).toBe(0);
    expect(await prisma.accesoEvaluacion.count({ where: { incidenteId: a.id } })).toBe(1);
    expect(await prisma.evidenciaIncidente.count({ where: { incidenteId: a.id, estado: 'disponible' } })).toBe(2);

    // Descartado: envio vaciado, fotos bloqueadas, sin publicacion y motivos y resumen con la marca.
    const envB = await prisma.envioIncidente.findUniqueOrThrow({ where: { incidenteId: b.id } });
    expect(envB).toMatchObject({ descripcion: null, latitud: null, longitud: null, telefonoContacto: null, codigoHuella: null, codigoEmitidoEn: null, precisionM: null });
    expect(envB.contenidoEliminadoEn).toEqual(reloj.ahora());
    expect(envB.categoriaId).toBe('robo');
    // La categoria sugerida no es narrativa: sigue a la categoria y se conserva tras el descarte.
    expect(envB.categoriaSugerida).toBe('asalto');
    expect(envA.categoriaSugerida).toBe('accidente-transito');
    expect(await prisma.evidenciaIncidente.findUniqueOrThrow({ where: { id: fotoB.id } })).toMatchObject({ estado: 'eliminacion_pendiente', motivoEliminacion: 'plazo' });
    expect(await prisma.publicacionIncidente.count({ where: { incidenteId: b.id } })).toBe(0);
    expect((await prisma.historialIncidente.findFirstOrThrow({ where: { incidenteId: b.id } })).motivo).toBe(MARCA_MOTIVO);
    expect((await prisma.incidente.findUniqueOrThrow({ where: { id: b.id } })).resumenCiudadano).toBe(MARCA_MOTIVO);
    expect(await prisma.historialIncidente.count({ where: { incidenteId: b.id } })).toBe(1);

    // Analisis olvido a los tres (el duplicado hereda el cierre de su principal) y la sugerencia.
    expect(await prisma.hechoAnalisis.count()).toBe(0);
    expect(await prisma.sugerenciaDuplicado.count()).toBe(0);
    expect((await prisma.incidente.findUniqueOrThrow({ where: { id: c.id } })).principalId).toBe(a.id);

    // Repetir la pasada no planifica ni cambia nada.
    const r1b = await conservacion.pasada();
    expect(r1b.planificadas).toBe(0);
    expect(await prisma.envioIncidente.findUniqueOrThrow({ where: { incidenteId: b.id } })).toEqual(envB);

    // La foto del descarte se borra del proveedor; la marca queda.
    await limpieza.ejecutar();
    expect(await prisma.evidenciaIncidente.findUniqueOrThrow({ where: { id: fotoB.id } })).toMatchObject({ estado: 'eliminada' });
    expect(await almacenEvidencias.existe(fotoB.publicId)).toBe(false);

    // --- 91 dias: fotos del atendido -----------------------------------------------------------------
    reloj.ir(new Date(cierre.getTime() + 91 * DIA));
    const r2 = await conservacion.pasada();
    expect(r2.completadas.fotos).toBe(2); // el atendido y su duplicado (sin fotos)
    expect(await prisma.evidenciaIncidente.count({ where: { incidenteId: a.id, estado: 'eliminacion_pendiente', motivoEliminacion: 'plazo' } })).toBe(2);
    await limpieza.ejecutar();
    for (const f of fotosA) expect(await almacenEvidencias.existe(f.publicId)).toBe(false);
    expect(await prisma.evidenciaIncidente.count({ where: { incidenteId: a.id, estado: 'eliminada' } })).toBe(2);

    // --- 12 meses: expediente --------------------------------------------------------------------------
    reloj.ir(new Date(Date.UTC(cierre.getUTCFullYear() + 1, cierre.getUTCMonth(), cierre.getUTCDate() + 1)));
    for (let i = 0; i < 4; i++) {
      await conservacion.pasada();
      reloj.avanzar(10 * 60_000); // supera la espera de un reintento (la principal espera a su duplicado)
    }
    for (const id of [a.id, b.id, c.id]) {
      const filas = await filasDe(id);
      expect(Object.entries(filas).filter(([, n]) => n > 0)).toEqual([]);
    }
    expect(await prisma.tareaConservacion.count({ where: { plazo: 'expediente', estado: 'completada' } })).toBe(3);

    // El log solo lleva cantidades: ninguna referencia ni identificador.
    const texto = JSON.stringify(logger.eventos);
    for (const x of [a, b, c]) {
      expect(texto).not.toContain(x.id);
      expect(texto).not.toContain(x.referencia);
    }
  });

  it('la principal espera a que se elimine el expediente de su duplicado', async () => {
    const { a, c } = await escenario();
    const ops = new PrismaConservacionOperaciones(prisma).participante();
    await expect(ops.pasos.expediente!(a.id)).rejects.toMatchObject({ name: 'DuplicadosPendientesError' });
    expect(await prisma.incidente.count({ where: { id: { in: [a.id, c.id] } } })).toBe(2);
  });

  it('el expediente no borra la marca de una foto que el proveedor aun conserva', async () => {
    const { b, cierre, fotoB } = await escenario();
    const reloj = relojDesde(new Date(cierre.getTime() + 366 * DIA));
    const conservacion = conservacionDe(prisma, new LoggerMemoria(), reloj.ahora);
    await conservacion.pasada();
    expect(await prisma.tareaConservacion.findFirstOrThrow({ where: { incidenteId: b.id, plazo: 'expediente' } })).toMatchObject({
      estado: 'pendiente',
      ultimoError: 'reportes:FotosPendientesError',
      pasosCompletados: ['eventos', 'analisis', 'alertas'],
    });
    expect(await prisma.evidenciaIncidente.findUniqueOrThrow({ where: { id: fotoB.id } })).toMatchObject({ estado: 'eliminacion_pendiente' });
    expect(await prisma.incidente.count({ where: { id: b.id } })).toBe(1);
  });

  it('reaplica el vaciado si una restauracion devuelve el contenido de un descarte vencido', async () => {
    const { b, cierre } = await escenario();
    const reloj = relojDesde(new Date(cierre.getTime() + 40 * DIA));
    const conservacion = conservacionDe(prisma, new LoggerMemoria(), reloj.ahora);
    await conservacion.pasada();
    // Restauracion simulada: la copia es anterior al vaciado y a sus tareas.
    await prisma.envioIncidente.update({
      where: { incidenteId: b.id },
      data: { descripcion: 'Me robaron la mochila en el paradero', latitud: 1, longitud: 1, telefonoContacto: '987654321', codigoHuella: 'c'.repeat(64), codigoEmitidoEn: cierre, contenidoEliminadoEn: null },
    });
    await prisma.tareaConservacion.deleteMany();
    await conservacion.pasada();
    expect(await prisma.envioIncidente.findUniqueOrThrow({ where: { incidenteId: b.id } })).toMatchObject({ descripcion: null, telefonoContacto: null, codigoHuella: null });
  });

  it('un incidente abierto no pierde nada y el duplicado de una principal abierta no vence', async () => {
    const op = await crearCuentaDePrueba(prisma, { rol: 'operador' });
    void op;
    const p = await registrarIncidente(app, prisma);
    const d = await registrarIncidente(app, prisma, { descripcion: 'Otro robo cerca del mercado' });
    const hace = new Date(Date.now() - 200 * DIA);
    await prisma.incidente.update({ where: { id: p.id }, data: { registradoEn: hace } });
    await prisma.incidente.update({ where: { id: d.id }, data: { principalId: p.id, estado: 'CERRADO', resultado: 'ATENDIDO', resumenCiudadano: 'Vinculado al principal.', cerradoEn: hace } });
    const logger = new LoggerMemoria();
    const r = await conservacionDe(prisma, logger, () => new Date()).pasada();
    expect(r.planificadas).toBe(0);
    expect(r.abiertos90).toBe(1);
    expect(await prisma.envioIncidente.count({ where: { descripcion: { not: null } } })).toBe(2);
  });
});

describe('Purgas por antiguedad', () => {
  it('auditoria a los 12 meses de cada evento, conservando el ultimo cambio de cada cuenta y categoria', async () => {
    const op = await crearCuentaDePrueba(prisma, { rol: 'operador' });
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const ciudadano = await crearCuentaDePrueba(prisma, { rol: 'ciudadano' });
    const abierto = await registrarIncidente(app, prisma);
    const viejo = new Date(Date.now() - 400 * DIA);
    const f = await foto(abierto.id, 1);
    await prisma.accesoEvidencia.create({ data: { evidenciaId: f.id, usuarioId: op.id, rol: 'operador', accedidoEn: viejo } });
    await prisma.accesoEvidencia.create({ data: { evidenciaId: f.id, usuarioId: op.id, rol: 'operador' } });
    await prisma.accesoContacto.create({ data: { incidenteId: abierto.id, usuarioId: op.id, modalidad: 'invitado', accedidoEn: viejo } });
    await prisma.historialEstadoCuenta.create({ data: { usuarioId: ciudadano.id, estadoAnterior: 'activo', estadoNuevo: 'suspendido', motivo: 'Reportes falsos reiterados', actorUsuarioId: admin.id, creadoEn: new Date(viejo.getTime() - DIA) } });
    await prisma.historialEstadoCuenta.create({ data: { usuarioId: ciudadano.id, estadoAnterior: 'suspendido', estadoNuevo: 'activo', motivo: 'Revisión favorable del caso', actorUsuarioId: admin.id, creadoEn: viejo } });
    await prisma.historialCategoria.create({ data: { categoriaId: 'robo', activa: false, motivo: 'Prueba de desactivación', actorUsuarioId: admin.id, creadoEn: new Date(viejo.getTime() - DIA) } });
    await prisma.historialCategoria.create({ data: { categoriaId: 'robo', activa: true, motivo: 'Prueba de reactivación', actorUsuarioId: admin.id, creadoEn: viejo } });

    const r = await conservacionDe(prisma, new LoggerMemoria()).pasada();
    expect(r.purgadas.auditoria_reportes).toBe(3);
    expect(r.purgadas.auditoria_identidad).toBe(1);
    expect(await prisma.accesoEvidencia.count()).toBe(1);
    expect(await prisma.accesoContacto.count()).toBe(0);
    expect(await prisma.historialEstadoCuenta.findMany({ select: { estadoNuevo: true } })).toEqual([{ estadoNuevo: 'activo' }]);
    expect(await prisma.historialCategoria.findMany({ select: { activa: true } })).toEqual([{ activa: true }]);
    expect(await prisma.envioIncidente.count({ where: { incidenteId: abierto.id, descripcion: { not: null } } })).toBe(1);
  });

  it('Outbox: borra los procesados de mas de 7 dias y conserva los fallidos y los recientes', async () => {
    await prisma.$executeRawUnsafe('TRUNCATE entregas_evento, eventos');
    const crear = async (diasAtras: number, estado: 'procesada' | 'fallida') => {
      const id = randomUUID();
      const t = new Date(Date.now() - diasAtras * DIA);
      await prisma.evento.create({ data: { id, tipo: 'HechoIncidente', version: 1, agregadoId: randomUUID(), carga: {}, ocurridoEn: t } });
      await prisma.entregaEvento.create({ data: { eventoId: id, consumidor: 'prueba', estado, procesadaEn: estado === 'procesada' ? t : null, creadaEn: t } });
      return id;
    };
    const viejo = await crear(8, 'procesada');
    const fallido = await crear(30, 'fallida');
    const reciente = await crear(2, 'procesada');
    const r = await conservacionDe(prisma, new LoggerMemoria()).pasada();
    expect(r.purgadas.outbox).toBe(1);
    const quedan = (await prisma.evento.findMany({ select: { id: true } })).map((e) => e.id).sort();
    expect(quedan).toEqual([fallido, reciente].sort());
    expect(await prisma.entregaEvento.count({ where: { eventoId: viejo } })).toBe(0);
  });
});
