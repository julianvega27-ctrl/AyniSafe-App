import type { PrismaClient } from '../../../generated/prisma/client';
import { clienteDe } from '../../../compartido/prisma-transaccion';
import type { ContextoTransaccional } from '../../../compartido/transaccion';
import type { TipoAviso } from '../dominio/avisos';
import type { Preferencias } from '../dominio/preferencias';
import type { AvisosRepositorio, CriterioPreventiva, EstadoPush, FilaAviso, NuevoAviso } from '../aplicacion/puertos';

interface FilaSql {
  id: string;
  usuario_id: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  incidente_id: string | null;
  referencia: string | null;
  distrito_id: string | null;
  creado_en: Date;
  leido_en: Date | null;
  push_estado: string;
}

const aFila = (f: FilaSql): FilaAviso => ({
  id: f.id,
  usuarioId: f.usuario_id,
  tipo: f.tipo as TipoAviso,
  titulo: f.titulo,
  mensaje: f.mensaje,
  incidenteId: f.incidente_id,
  referencia: f.referencia,
  distritoId: f.distrito_id,
  creadoEn: f.creado_en,
  leidoEn: f.leido_en,
  pushEstado: f.push_estado as EstadoPush,
});

const COLUMNAS = 'id::text, usuario_id::text, tipo, titulo, mensaje, incidente_id::text, referencia, distrito_id, creado_en, leido_en, push_estado';

/** Persistencia del modulo Alertas (P8). Solo lee y escribe sus cuatro tablas. */
export class PrismaAvisosAdapter implements AvisosRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  async insertar(
    tx: ContextoTransaccional,
    evento: { readonly id: string; readonly ocurridoEn: Date },
    avisos: readonly NuevoAviso[],
    venceEn: Date,
  ): Promise<readonly string[]> {
    if (avisos.length === 0) return [];
    // Un solo INSERT con unnest: idempotente por (usuario_id, clave).
    const filas = await clienteDe(tx).$queryRaw<{ id: string }[]>`
      INSERT INTO avisos (usuario_id, tipo, clave, incidente_id, referencia, distrito_id, titulo, mensaje, evento_id, creado_en, vence_en)
      SELECT u::uuid, t, c, i::uuid, r, d, ti, m, ${evento.id}::uuid, ${evento.ocurridoEn}, ${venceEn}
        FROM unnest(
          ${avisos.map((a) => a.usuarioId)}::text[], ${avisos.map((a) => a.tipo)}::text[], ${avisos.map((a) => a.clave)}::text[],
          ${avisos.map((a) => a.incidenteId)}::text[], ${avisos.map((a) => a.referencia)}::text[], ${avisos.map((a) => a.distritoId)}::text[],
          ${avisos.map((a) => a.titulo)}::text[], ${avisos.map((a) => a.mensaje)}::text[]
        ) AS x(u, t, c, i, r, d, ti, m)
      ON CONFLICT (usuario_id, clave) DO NOTHING
      RETURNING id::text`;
    return filas.map((f) => f.id);
  }

  async listar(usuarioId: string, filtro: { readonly noLeidos: boolean; readonly limite: number }, ahora: Date): Promise<readonly FilaAviso[]> {
    const filas = await this.prisma.$queryRawUnsafe<FilaSql[]>(
      `SELECT ${COLUMNAS} FROM avisos
        WHERE usuario_id = $1::uuid AND vence_en > $2 ${filtro.noLeidos ? 'AND leido_en IS NULL' : ''}
        ORDER BY creado_en DESC, id DESC LIMIT $3`,
      usuarioId,
      ahora,
      filtro.limite,
    );
    return filas.map(aFila);
  }

  async contarNoLeidos(usuarioId: string, ahora: Date): Promise<number> {
    const [f] = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM avisos WHERE usuario_id = ${usuarioId}::uuid AND leido_en IS NULL AND vence_en > ${ahora}`;
    return f?.n ?? 0;
  }

  async marcarLeido(usuarioId: string, avisoId: string, ahora: Date): Promise<boolean> {
    // Repetir conserva el primer instante de lectura y sigue siendo exito.
    const n = await this.prisma.$executeRaw`
      UPDATE avisos SET leido_en = COALESCE(leido_en, ${ahora})
       WHERE id = ${avisoId}::uuid AND usuario_id = ${usuarioId}::uuid AND vence_en > ${ahora}`;
    return n === 1;
  }

  marcarTodos(usuarioId: string, ahora: Date): Promise<number> {
    return this.prisma.$executeRaw`
      UPDATE avisos SET leido_en = ${ahora}
       WHERE usuario_id = ${usuarioId}::uuid AND leido_en IS NULL AND vence_en > ${ahora}`;
  }

  async aviso(avisoId: string): Promise<FilaAviso | null> {
    const filas = await this.prisma.$queryRawUnsafe<FilaSql[]>(`SELECT ${COLUMNAS} FROM avisos WHERE id = $1::uuid`, avisoId);
    return filas[0] ? aFila(filas[0]) : null;
  }

  async marcarPush(avisoId: string, estado: EstadoPush): Promise<void> {
    await this.prisma.$executeRaw`UPDATE avisos SET push_estado = ${estado} WHERE id = ${avisoId}::uuid`;
  }

  async preferencias(usuarioId: string): Promise<Preferencias | null> {
    const p = await this.prisma.preferenciasAlertas.findUnique({ where: { usuarioId } });
    return p
      ? {
          preventivasActivas: p.preventivasActivas,
          distritos: p.distritos,
          categorias: p.categorias,
          cercaniaActiva: p.cercaniaActiva,
          seguimientoActivo: p.seguimientoActivo,
        }
      : null;
  }

  async guardarPreferencias(usuarioId: string, p: Preferencias): Promise<void> {
    const datos = {
      preventivasActivas: p.preventivasActivas,
      distritos: [...p.distritos],
      categorias: [...p.categorias],
      cercaniaActiva: p.cercaniaActiva,
      seguimientoActivo: p.seguimientoActivo,
    };
    await this.prisma.$executeRaw`
      INSERT INTO preferencias_alertas (usuario_id, preventivas_activas, distritos, categorias, cercania_activa, seguimiento_activo)
      VALUES (${usuarioId}::uuid, ${datos.preventivasActivas}, ${datos.distritos}::text[], ${datos.categorias}::text[],
              ${datos.cercaniaActiva}, ${datos.seguimientoActivo})
      ON CONFLICT (usuario_id) DO UPDATE SET
        preventivas_activas = EXCLUDED.preventivas_activas, distritos = EXCLUDED.distritos, categorias = EXCLUDED.categorias,
        cercania_activa = EXCLUDED.cercania_activa, seguimiento_activo = EXCLUDED.seguimiento_activo,
        actualizado_en = clock_timestamp()`;
  }

  async seguimientoDesactivado(ids: readonly string[]): Promise<ReadonlySet<string>> {
    if (ids.length === 0) return new Set();
    const filas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT usuario_id::text AS id FROM preferencias_alertas
       WHERE usuario_id = ANY(${[...ids]}::uuid[]) AND NOT seguimiento_activo`;
    return new Set(filas.map((f) => f.id));
  }

  async suscriptores(c: CriterioPreventiva): Promise<readonly string[]> {
    // Distrito suscrito o cercania con ubicacion vigente dentro del radio (haversine, metros).
    const filas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.usuario_id::text AS id
        FROM preferencias_alertas p
        LEFT JOIN ubicaciones_alerta u
          ON u.usuario_id = p.usuario_id AND p.cercania_activa AND u.vence_en > ${c.ahora}
       WHERE p.preventivas_activas
         AND ${c.categoriaId} = ANY(p.categorias)
         AND (${c.distritoId} = ANY(p.distritos)
              OR (u.usuario_id IS NOT NULL AND
                  2 * 6371000 * asin(least(1, sqrt(
                    power(sin(radians(u.latitud - ${c.latitud}::float8) / 2), 2) +
                    cos(radians(${c.latitud}::float8)) * cos(radians(u.latitud)) *
                    power(sin(radians(u.longitud - ${c.longitud}::float8) / 2), 2)))) <= ${c.radioM}::float8))
       ORDER BY p.usuario_id`;
    return filas.map((f) => f.id);
  }

  async ubicacion(usuarioId: string): Promise<{ readonly compartidaEn: Date; readonly venceEn: Date } | null> {
    const u = await this.prisma.ubicacionAlerta.findUnique({ where: { usuarioId }, select: { compartidaEn: true, venceEn: true } });
    return u ?? null;
  }

  async guardarUbicacion(usuarioId: string, u: { readonly latitud: number; readonly longitud: number; readonly compartidaEn: Date; readonly venceEn: Date }): Promise<void> {
    await this.prisma.ubicacionAlerta.upsert({
      where: { usuarioId },
      create: { usuarioId, latitud: u.latitud, longitud: u.longitud, compartidaEn: u.compartidaEn, venceEn: u.venceEn },
      update: { latitud: u.latitud, longitud: u.longitud, compartidaEn: u.compartidaEn, venceEn: u.venceEn },
    });
  }

  async borrarUbicacion(usuarioId: string): Promise<boolean> {
    return (await this.prisma.ubicacionAlerta.deleteMany({ where: { usuarioId } })).count > 0;
  }

  async registrarDispositivo(d: { readonly usuarioId: string; readonly sesionId: string; readonly token: string; readonly plataforma: 'android' | 'ios' }): Promise<void> {
    // El token pasa a la sesion que lo registra (otra cuenta en el mismo dispositivo lo reclama).
    await this.prisma.$executeRaw`
      INSERT INTO dispositivos_push (usuario_id, sesion_id, token, plataforma)
      VALUES (${d.usuarioId}::uuid, ${d.sesionId}::uuid, ${d.token}, ${d.plataforma})
      ON CONFLICT (token) DO UPDATE SET usuario_id = EXCLUDED.usuario_id, sesion_id = EXCLUDED.sesion_id,
        plataforma = EXCLUDED.plataforma, creado_en = clock_timestamp()`;
  }

  async retirarDispositivo(usuarioId: string, token: string): Promise<boolean> {
    return (await this.prisma.dispositivoPush.deleteMany({ where: { usuarioId, token } })).count > 0;
  }

  async tokens(usuarioId: string): Promise<readonly { readonly id: string; readonly token: string; readonly sesionId: string }[]> {
    return this.prisma.dispositivoPush.findMany({
      where: { usuarioId },
      select: { id: true, token: true, sesionId: true },
      orderBy: { creadoEn: 'desc' },
      take: 20,
    });
  }

  async borrarDispositivos(ids: readonly string[]): Promise<void> {
    if (ids.length) await this.prisma.dispositivoPush.deleteMany({ where: { id: { in: [...ids] } } });
  }

  async sesionesConDispositivo(lote: number): Promise<readonly string[]> {
    const filas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT sesion_id::text AS id FROM dispositivos_push ORDER BY 1 LIMIT ${lote}`;
    return filas.map((f) => f.id);
  }

  async borrarDispositivosDeSesiones(sesionIds: readonly string[]): Promise<number> {
    if (sesionIds.length === 0) return 0;
    return (await this.prisma.dispositivoPush.deleteMany({ where: { sesionId: { in: [...sesionIds] } } })).count;
  }

  async limpiar(ahora: Date, lote: number): Promise<{ readonly avisos: number; readonly ubicaciones: number }> {
    const avisos = await this.prisma.$executeRaw`
      DELETE FROM avisos WHERE id IN (SELECT id FROM avisos WHERE vence_en <= ${ahora} ORDER BY vence_en LIMIT ${lote})`;
    const ubicaciones = await this.prisma.$executeRaw`
      DELETE FROM ubicaciones_alerta WHERE usuario_id IN (
        SELECT usuario_id FROM ubicaciones_alerta WHERE vence_en <= ${ahora} ORDER BY vence_en LIMIT ${lote})`;
    return { avisos, ubicaciones };
  }
}
