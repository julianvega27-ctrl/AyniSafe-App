import type { PrismaClient } from '../../../generated/prisma/client';
import { clienteDe } from '../../../compartido/prisma-transaccion';
import type { ContextoTransaccional } from '../../../compartido/transaccion';
import type {
  AmbitoBandeja,
  CursorFifo,
  FilaBandeja,
  FiltroMapaOperativo,
  FiltroResponsable,
  ParticipacionVisible,
  EnrutamientoGuardado,
  EnrutamientosRepositorio,
  NuevaParticipacion,
  PendienteFila,
} from '../aplicacion/enrutamiento';
import {
  faltantesDesdeJson,
  resultadoDe,
  type Faltante,
  type InstitucionDestino,
  type Papel,
  type ParticipacionVigente,
  type ResultadoEnrutamiento,
} from '../dominio/matriz';
import type { CambioEnrutamiento, OrigenParticipacion, ParticipanteIncidente } from '../aplicacion/enrutamiento';

interface FilaBandejaSql {
  readonly incidente_id: string;
  readonly referencia: string;
  readonly estado: string;
  readonly registrado_en: Date;
  readonly categoria_id: string;
  readonly distrito_id: string | null;
  readonly revision_medica_pendiente: boolean;
  readonly papel: string;
  readonly origen: string;
  readonly institucion: string;
  readonly verificacion: string;
  readonly resultado_cierre: string | null;
  readonly responsable_id: string | null;
  readonly vinculado: boolean;
  readonly prioridad: string;
  readonly prioridad_origen: string | null;
  readonly cierre_efectivo: Date | null;
}

const aFilaBandeja = (f: FilaBandejaSql): FilaBandeja => ({
  incidenteId: f.incidente_id,
  referencia: f.referencia,
  estado: f.estado,
  registradoEn: f.registrado_en,
  categoriaId: f.categoria_id,
  distritoId: f.distrito_id,
  revisionMedicaPendiente: f.revision_medica_pendiente,
  papel: f.papel as Papel,
  origen: f.origen as OrigenParticipacion,
  institucion: f.institucion as InstitucionDestino,
  verificacion: f.verificacion,
  resultadoCierre: f.resultado_cierre,
  responsableId: f.responsable_id,
  vinculado: f.vinculado,
  prioridad: f.prioridad,
  prioridadOrigen: f.prioridad_origen,
  cierreEfectivo: f.cierre_efectivo,
});

/** Cierre del incidente o, si es un duplicado vinculado, el de su principal; null mientras siga abierto. */
const CIERRE_EFECTIVO = `CASE WHEN COALESCE(pr.estado, i.estado) = 'CERRADO' THEN (CASE WHEN pr.id IS NULL THEN i.cerrado_en ELSE pr.cerrado_en END) END`;

/**
 * Segunda version (spec `consultas/archivo-panel`): excluye los incidentes cerrados en un mes ya documentado
 * por el informe de la sede, salvo los restituidos. `m` y `r` son las posiciones de los parametros con los
 * meses (date[], primer dia en hora de Lima) y los incidentes restituidos (uuid[]). Un cierre nulo no excluye.
 */
const sinArchivados = (m: number, r: number) => `
         AND NOT coalesce(
           date_trunc('month', (${CIERRE_EFECTIVO}) AT TIME ZONE 'America/Lima')::date = ANY($${m}::date[])
           AND p.incidente_id <> ALL($${r}::uuid[]), false)`;
const mesesArchivados = (a: AmbitoBandeja) => [...(a.archivo?.meses ?? [])];
const restituidos = (a: AmbitoBandeja) => [...(a.archivo?.restituidos ?? [])];

// Visibilidad por ambito vigente: $1 sede, $2 distritos, $3 categorias.
const SELECT_BANDEJA = `
  SELECT p.incidente_id, i.referencia, COALESCE(pr.estado, i.estado) AS estado, e.registrado_en, e.categoria_id, e.distrito_id,
         e.revision_medica_pendiente, p.papel, p.origen, p.institucion,
         i.verificacion, CASE WHEN pr.id IS NULL THEN i.resultado ELSE pr.resultado END AS resultado_cierre,
         (i.principal_id IS NOT NULL) AS vinculado, i.prioridad, i.prioridad_origen,
         ${CIERRE_EFECTIVO} AS cierre_efectivo,
         (SELECT a.operador_id::text FROM asignaciones_incidente a
           WHERE a.incidente_id = p.incidente_id AND a.institucion = p.institucion AND a.activa) AS responsable_id
    FROM participaciones_incidente p
    JOIN enrutamientos_incidente e ON e.incidente_id = p.incidente_id
    JOIN incidentes i ON i.id = p.incidente_id
    LEFT JOIN incidentes pr ON pr.id = i.principal_id
   WHERE p.sede_id = $1::uuid AND p.retirada_en IS NULL
     AND (p.origen = 'designacion' OR (e.distrito_id = ANY($2::text[]) AND e.categoria_id = ANY($3::text[])))`;

interface Fila {
  readonly incidente_id: string;
  readonly version_regla: string;
  readonly categoria_id: string;
  readonly distrito_id: string | null;
  readonly resultado: string;
  readonly revision_medica_pendiente: boolean;
  readonly faltantes: unknown;
  readonly registrado_en: Date;
}

const aEnrutamiento = (f: Fila): EnrutamientoGuardado => ({
  incidenteId: f.incidente_id,
  versionRegla: f.version_regla,
  categoriaId: f.categoria_id,
  distritoId: f.distrito_id,
  resultado: f.resultado as ResultadoEnrutamiento,
  revisionMedicaPendiente: f.revision_medica_pendiente,
  faltantes: faltantesDesdeJson(f.faltantes),
  registradoEn: f.registrado_en,
});

const COLUMNAS = 'incidente_id, version_regla, categoria_id, distrito_id, resultado, revision_medica_pendiente, faltantes, registrado_en';

/** Enrutamientos y participaciones (solo Operaciones accede a estas tablas). */
export class PrismaEnrutamientosAdapter implements EnrutamientosRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  async existe(incidenteId: string): Promise<boolean> {
    const filas = await this.prisma.$queryRaw<unknown[]>`
      SELECT 1 FROM enrutamientos_incidente WHERE incidente_id = ${incidenteId}::uuid`;
    return filas.length > 0;
  }

  async insertar(
    tx: ContextoTransaccional,
    d: Omit<EnrutamientoGuardado, 'registradoEn'> & { readonly eventoId: string },
  ): Promise<boolean> {
    // ON CONFLICT no aborta la transaccion: una entrega repetida simplemente no inserta.
    const filas = await clienteDe(tx).$queryRaw<{ incidente_id: string }[]>`
      INSERT INTO enrutamientos_incidente
        (incidente_id, evento_id, version_regla, categoria_id, distrito_id, resultado,
         revision_medica_pendiente, faltantes, registrado_en)
      SELECT i.id, ${d.eventoId}::uuid, ${d.versionRegla}, ${d.categoriaId}, ${d.distritoId}, ${d.resultado},
             ${d.revisionMedicaPendiente}, ${JSON.stringify(d.faltantes)}::jsonb, i.registrado_en
        FROM incidentes i WHERE i.id = ${d.incidenteId}::uuid
      ON CONFLICT DO NOTHING
      RETURNING incidente_id`;
    return filas.length > 0;
  }

  async proponerPrioridad(tx: ContextoTransaccional, incidenteId: string, valor: string, version: string): Promise<void> {
    await clienteDe(tx).$executeRaw`
      UPDATE incidentes SET prioridad = ${valor}, prioridad_origen = 'propuesta', prioridad_version = ${version}
       WHERE id = ${incidenteId}::uuid AND prioridad_origen IS NULL`;
  }

  async insertarParticipaciones(tx: ContextoTransaccional, incidenteId: string, lista: readonly NuevaParticipacion[]): Promise<number> {
    let total = 0;
    for (const p of lista) {
      total += await clienteDe(tx).$executeRaw`
        INSERT INTO participaciones_incidente (incidente_id, sede_id, institucion, papel, origen, designado_por, motivo)
        VALUES (${incidenteId}::uuid, ${p.sedeId}::uuid, ${p.institucion}, ${p.papel}, ${p.origen},
                ${p.designadoPor ?? null}::uuid, ${p.motivo ?? null})
        ON CONFLICT (incidente_id, sede_id) DO UPDATE
           SET papel = EXCLUDED.papel, origen = EXCLUDED.origen, retirada_en = NULL, causa_retiro = NULL,
               actualizado_en = CURRENT_TIMESTAMP
         WHERE participaciones_incidente.retirada_en IS NOT NULL`;
    }
    return total;
  }

  async bloquear(tx: ContextoTransaccional, incidenteId: string): Promise<EnrutamientoGuardado | null> {
    const filas = await clienteDe(tx).$queryRawUnsafe<Fila[]>(
      `SELECT ${COLUMNAS} FROM enrutamientos_incidente WHERE incidente_id = $1::uuid FOR UPDATE`,
      incidenteId,
    );
    return filas[0] ? aEnrutamiento(filas[0]) : null;
  }

  async actualizarFaltantes(tx: ContextoTransaccional, incidenteId: string, faltantes: readonly Faltante[]): Promise<void> {
    const resultado = faltantes.length === 0 ? 'ENRUTADO' : 'ENRUTAMIENTO_PENDIENTE';
    await clienteDe(tx).$executeRaw`
      UPDATE enrutamientos_incidente
         SET faltantes = ${JSON.stringify(faltantes)}::jsonb, resultado = ${resultado}, actualizado_en = CURRENT_TIMESTAMP
       WHERE incidente_id = ${incidenteId}::uuid`;
  }

  async pendientes(despuesDe: CursorFifo | null, limite: number): Promise<readonly PendienteFila[]> {
    const filas = await this.prisma.$queryRawUnsafe<(Fila & { referencia: string })[]>(
      `SELECT e.incidente_id, e.version_regla, e.categoria_id, e.distrito_id, e.resultado, e.revision_medica_pendiente,
              e.faltantes, e.registrado_en, i.referencia
         FROM enrutamientos_incidente e JOIN incidentes i ON i.id = e.incidente_id
        WHERE e.resultado = 'ENRUTAMIENTO_PENDIENTE'
          AND ($1::timestamptz IS NULL OR (e.registrado_en, e.incidente_id) > ($1::timestamptz, $2::uuid))
        ORDER BY e.registrado_en, e.incidente_id
        LIMIT $3`,
      despuesDe?.registradoEn ?? null,
      despuesDe?.incidenteId ?? null,
      limite,
    );
    return filas.map((f) => ({ ...aEnrutamiento(f), referencia: f.referencia }));
  }

  async bandeja(ambito: AmbitoBandeja, despuesDe: CursorFifo | null, limite: number, filtro: FiltroResponsable | null = null): Promise<readonly FilaBandeja[]> {
    const filas = await this.prisma.$queryRawUnsafe<FilaBandejaSql[]>(
      `${SELECT_BANDEJA}
         AND ($4::timestamptz IS NULL OR (e.registrado_en, e.incidente_id) > ($4::timestamptz, $5::uuid))
         AND ($7::text IS NULL
           OR ($7 = 'sin_tomar' AND i.estado <> 'CERRADO' AND i.principal_id IS NULL
               AND NOT EXISTS (SELECT 1 FROM asignaciones_incidente a
                                WHERE a.incidente_id = p.incidente_id AND a.institucion = p.institucion AND a.activa))
           OR ($7 = 'mios' AND EXISTS (SELECT 1 FROM asignaciones_incidente a
                                WHERE a.incidente_id = p.incidente_id AND a.institucion = p.institucion AND a.activa
                                  AND a.operador_id = $8::uuid)))${sinArchivados(9, 10)}
       ORDER BY e.registrado_en, e.incidente_id
       LIMIT $6`,
      ambito.sedeId,
      [...ambito.distritos],
      [...ambito.categorias],
      despuesDe?.registradoEn ?? null,
      despuesDe?.incidenteId ?? null,
      limite,
      filtro?.tipo ?? null,
      filtro?.usuarioId ?? null,
      mesesArchivados(ambito),
      restituidos(ambito),
    );
    return filas.map(aFilaBandeja);
  }

  /** Mapa operativo (P7 grupo B): participaciones visibles de la sede, las mas recientes primero. */
  async mapa(ambito: AmbitoBandeja, filtro: FiltroMapaOperativo, limite: number): Promise<readonly FilaBandeja[]> {
    const filas = await this.prisma.$queryRawUnsafe<FilaBandejaSql[]>(
      `${SELECT_BANDEJA}
         AND e.registrado_en >= $4::timestamptz
         AND ($5::text IS NULL OR e.distrito_id = $5)
         AND ($6::text IS NULL OR e.categoria_id = $6)${sinArchivados(8, 9)}
       ORDER BY e.registrado_en DESC, e.incidente_id
       LIMIT $7`,
      ambito.sedeId,
      [...ambito.distritos],
      [...ambito.categorias],
      filtro.desde,
      filtro.distritoId,
      filtro.categoriaId,
      limite,
      mesesArchivados(ambito),
      restituidos(ambito),
    );
    return filas.map(aFilaBandeja);
  }

  async participacionDe(ambito: AmbitoBandeja, incidenteId: string): Promise<ParticipacionVisible | null> {
    const filas = await this.prisma.$queryRawUnsafe<FilaBandejaSql[]>(
      `${SELECT_BANDEJA} AND p.incidente_id = $4::uuid`,
      ambito.sedeId,
      [...ambito.distritos],
      [...ambito.categorias],
      incidenteId,
    );
    if (!filas[0]) return null;
    const otras = await this.prisma.$queryRaw<{ institucion: string }[]>`
      SELECT DISTINCT institucion FROM participaciones_incidente
       WHERE incidente_id = ${incidenteId}::uuid AND sede_id <> ${ambito.sedeId}::uuid AND retirada_en IS NULL
       ORDER BY institucion`;
    return { ...aFilaBandeja(filas[0]), otrasInstituciones: otras.map((o) => o.institucion as InstitucionDestino) };
  }

  async participaciones(tx: ContextoTransaccional, incidenteId: string) {
    const filas = await clienteDe(tx).$queryRaw<{ institucion: string; papel: string }[]>`
      SELECT institucion, papel FROM participaciones_incidente
       WHERE incidente_id = ${incidenteId}::uuid AND retirada_en IS NULL ORDER BY creado_en, id`;
    return filas.map((f) => ({ institucion: f.institucion as InstitucionDestino, papel: f.papel as Papel }));
  }

  async participantes(incidenteId: string): Promise<readonly ParticipanteIncidente[]> {
    const filas = await this.prisma.$queryRaw<{ sede_id: string; institucion: string; papel: string; origen: string }[]>`
      SELECT sede_id::text, institucion, papel, origen FROM participaciones_incidente
       WHERE incidente_id = ${incidenteId}::uuid AND retirada_en IS NULL ORDER BY creado_en, id`;
    return filas.map((f) => ({
      sedeId: f.sede_id,
      institucion: f.institucion as InstitucionDestino,
      papel: f.papel as Papel,
      origen: f.origen as OrigenParticipacion,
    }));
  }

  async actualizarPapel(tx: ContextoTransaccional, incidenteId: string, institucion: InstitucionDestino, papel: Papel): Promise<void> {
    await clienteDe(tx).$executeRaw`
      UPDATE participaciones_incidente SET papel = ${papel}, actualizado_en = CURRENT_TIMESTAMP
       WHERE incidente_id = ${incidenteId}::uuid AND institucion = ${institucion} AND retirada_en IS NULL`;
  }

  async actualizarRevisionMedica(tx: ContextoTransaccional, incidenteId: string, pendiente: boolean): Promise<void> {
    await clienteDe(tx).$executeRaw`
      UPDATE enrutamientos_incidente SET revision_medica_pendiente = ${pendiente}, actualizado_en = CURRENT_TIMESTAMP
       WHERE incidente_id = ${incidenteId}::uuid`;
  }

  async registrarCambio(tx: ContextoTransaccional, c: CambioEnrutamiento): Promise<void> {
    await clienteDe(tx).$executeRaw`
      INSERT INTO cambios_enrutamiento (incidente_id, version_evaluacion, origen, actor_tipo, actor_usuario_id, antes, despues)
      VALUES (${c.incidenteId}::uuid, ${c.versionEvaluacion}::int, ${c.origen ?? 'condicion_medica'}, ${c.actorTipo}, ${c.actorUsuarioId}::uuid,
              ${JSON.stringify(c.antes)}::jsonb, ${JSON.stringify(c.despues)}::jsonb)`;
  }

  async vigentes(tx: ContextoTransaccional, incidenteId: string): Promise<readonly ParticipacionVigente[]> {
    const filas = await clienteDe(tx).$queryRaw<{ sede_id: string; institucion: string; papel: string; origen: string }[]>`
      SELECT sede_id::text, institucion, papel, origen FROM participaciones_incidente
       WHERE incidente_id = ${incidenteId}::uuid AND retirada_en IS NULL ORDER BY creado_en, id`;
    return filas.map((f) => ({
      sedeId: f.sede_id,
      institucion: f.institucion as InstitucionDestino,
      papel: f.papel as Papel,
      designada: f.origen === 'designacion',
    }));
  }

  async retirar(tx: ContextoTransaccional, incidenteId: string, sedes: readonly string[]): Promise<void> {
    if (sedes.length === 0) return;
    await clienteDe(tx).$executeRaw`
      UPDATE participaciones_incidente
         SET retirada_en = clock_timestamp(), causa_retiro = 'reclasificacion', actualizado_en = CURRENT_TIMESTAMP
       WHERE incidente_id = ${incidenteId}::uuid AND sede_id = ANY(${[...sedes]}::uuid[]) AND retirada_en IS NULL`;
  }

  async corregirCategoria(
    tx: ContextoTransaccional,
    incidenteId: string,
    c: { readonly categoriaId: string; readonly faltantes: readonly Faltante[]; readonly revisionMedicaPendiente: boolean },
  ): Promise<void> {
    await clienteDe(tx).$executeRaw`
      UPDATE enrutamientos_incidente
         SET categoria_id = ${c.categoriaId}, faltantes = ${JSON.stringify(c.faltantes)}::jsonb,
             resultado = ${resultadoDe(c.faltantes)}, revision_medica_pendiente = ${c.revisionMedicaPendiente},
             actualizado_en = CURRENT_TIMESTAMP
       WHERE incidente_id = ${incidenteId}::uuid`;
  }

  async categorias(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const filas = await this.prisma.$queryRaw<{ incidente_id: string; categoria_id: string }[]>`
      SELECT incidente_id::text, categoria_id FROM enrutamientos_incidente WHERE incidente_id = ANY(${[...ids]}::uuid[])`;
    return new Map(filas.map((f) => [f.incidente_id, f.categoria_id]));
  }

  async principales(ids: readonly string[]): Promise<ReadonlyMap<string, InstitucionDestino>> {
    const filas = await this.prisma.$queryRaw<{ incidente_id: string; institucion: string }[]>`
      SELECT DISTINCT incidente_id, institucion FROM participaciones_incidente
       WHERE incidente_id = ANY(${[...ids]}::uuid[]) AND papel = 'principal' AND retirada_en IS NULL`;
    return new Map(filas.map((f) => [f.incidente_id, f.institucion as InstitucionDestino]));
  }
}
