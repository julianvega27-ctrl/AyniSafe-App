import type { PrismaClient } from '../../../generated/prisma/client';
import type { AccionContacto, CambioContacto, ContactosRepositorio } from '../aplicacion/contactos.use-case';
import type { Contacto, DatosContacto, InstitucionContacto } from '../dominio/contactos';

interface Fila {
  id: string;
  institucion: string;
  nombre: string;
  numero: string;
  distrito_id: string | null;
  fuente: string;
  verificado_en: string;
  activo: boolean;
  actualizado_en: Date;
}

const COLUMNAS = `id::text, institucion, nombre, numero, distrito_id, fuente, to_char(verificado_en, 'YYYY-MM-DD') AS verificado_en, activo, actualizado_en`;

const contacto = (f: Fila): Contacto => ({
  id: f.id,
  institucion: f.institucion as InstitucionContacto,
  nombre: f.nombre,
  numero: f.numero,
  distritoId: f.distrito_id,
  fuente: f.fuente,
  verificadoEn: f.verificado_en,
  activo: f.activo,
  actualizadoEn: f.actualizado_en,
});

const CAMPOS: readonly (keyof DatosContacto)[] = ['institucion', 'nombre', 'numero', 'distritoId', 'fuente', 'verificadoEn'];

/** Consolidacion 11 (design.md D5): contactos de emergencia y su historial, tablas propias de Consultas. */
export class PrismaContactosAdapter implements ContactosRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  async listar(soloActivos: boolean): Promise<Contacto[]> {
    const filas = await this.prisma.$queryRawUnsafe<Fila[]>(
      `SELECT ${COLUMNAS} FROM contactos_emergencia ${soloActivos ? 'WHERE activo' : ''} ORDER BY creado_en, id`,
    );
    return filas.map(contacto);
  }

  async crear(d: DatosContacto, actor: string, maximoActivos: number): Promise<Contacto | null> {
    return this.prisma.$transaction(async (tx) => {
      // Serializa las altas y reactivaciones para respetar el tope de activos.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('contactos_emergencia'))::text`;
      const n = (await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM contactos_emergencia WHERE activo`)[0]?.n ?? 0;
      if (n >= maximoActivos) return null;
      const filas = await tx.$queryRawUnsafe<Fila[]>(
        `INSERT INTO contactos_emergencia (institucion, nombre, numero, distrito_id, fuente, verificado_en, actor_usuario_id)
         VALUES ($1, $2, $3, $4, $5, $6::date, $7::uuid) RETURNING ${COLUMNAS}`,
        d.institucion, d.nombre, d.numero, d.distritoId, d.fuente, d.verificadoEn, actor,
      );
      const creado = contacto(filas[0]!);
      await tx.$executeRaw`
        INSERT INTO historial_contactos (contacto_id, accion, actor_usuario_id) VALUES (${creado.id}::uuid, 'crear', ${actor}::uuid)`;
      return creado;
    });
  }

  async actualizar(
    id: string,
    cambios: Partial<DatosContacto> & { readonly activo?: boolean },
    actor: string,
    maximoActivos: number,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('contactos_emergencia'))::text`;
      const filas = await tx.$queryRawUnsafe<Fila[]>(`SELECT ${COLUMNAS} FROM contactos_emergencia WHERE id = $1::uuid FOR UPDATE`, id);
      if (!filas[0]) return { tipo: 'no_encontrado' } as const;
      const actual = contacto(filas[0]);
      let accion: AccionContacto;
      let siguiente: Contacto;
      if (cambios.activo !== undefined) {
        if (cambios.activo === actual.activo) return { tipo: 'sin_cambios' } as const;
        if (cambios.activo) {
          const n = (await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM contactos_emergencia WHERE activo`)[0]?.n ?? 0;
          if (n >= maximoActivos) return { tipo: 'limite' } as const;
        }
        accion = cambios.activo ? 'reactivar' : 'desactivar';
        siguiente = { ...actual, activo: cambios.activo };
      } else {
        const distintos = CAMPOS.filter((c) => c in cambios && cambios[c] !== actual[c]);
        if (distintos.length === 0) return { tipo: 'sin_cambios' } as const;
        accion = 'editar';
        siguiente = { ...actual, ...cambios };
      }
      const r = await tx.$queryRawUnsafe<Fila[]>(
        `UPDATE contactos_emergencia
            SET institucion = $2, nombre = $3, numero = $4, distrito_id = $5, fuente = $6, verificado_en = $7::date,
                activo = $8, actor_usuario_id = $9::uuid, actualizado_en = clock_timestamp()
          WHERE id = $1::uuid RETURNING ${COLUMNAS}`,
        id, siguiente.institucion, siguiente.nombre, siguiente.numero, siguiente.distritoId, siguiente.fuente, siguiente.verificadoEn,
        siguiente.activo, actor,
      );
      await tx.$executeRaw`
        INSERT INTO historial_contactos (contacto_id, accion, actor_usuario_id) VALUES (${id}::uuid, ${accion}, ${actor}::uuid)`;
      return { tipo: 'actualizado', contacto: contacto(r[0]!), accion } as const;
    });
  }

  async historial(limite: number): Promise<CambioContacto[]> {
    const filas = await this.prisma.$queryRaw<{ contacto_id: string; nombre: string; accion: AccionContacto; actor_usuario_id: string; creado_en: Date }[]>`
      SELECT h.contacto_id::text, c.nombre, h.accion, h.actor_usuario_id::text, h.creado_en
        FROM historial_contactos h JOIN contactos_emergencia c ON c.id = h.contacto_id
       ORDER BY h.creado_en DESC, h.id DESC LIMIT ${limite}`;
    return filas.map((f) => ({
      contactoId: f.contacto_id,
      nombreContacto: f.nombre,
      accion: f.accion,
      actorUsuarioId: f.actor_usuario_id,
      creadoEn: f.creado_en,
    }));
  }
}
