/**
 * Informes de sede (spec `consultas/informes-sede`, design.md D2–D5 y D10). Reune los datos por los puertos
 * de Operaciones, Reportes e Identidad, arma la estructura en el dominio (donde se aplican las exclusiones)
 * y la entrega al generador de PDF. El mensual se archiva una sola vez por sede y mes; el quincenal se
 * genera a demanda y no se guarda. Cada generacion y descarga queda en la auditoria de informes. Un informe
 * de mas de `INCIDENTES_POR_PARTE` incidentes se divide en partes (tarea 5.6): el mensual guarda todas sus
 * partes juntas y el quincenal entrega la parte pedida.
 */
import type { ExclusionTareas } from '../../../compartido/tareas/exclusion';
import { createHash } from 'node:crypto';
import type { Logger } from '../../../compartido/logger';
import type { GeneradorPdfPort } from '../dominio/documento-pdf';
import {
  INCIDENTES_POR_PARTE,
  mesesCerrados,
  partesInformeSede,
  periodoMensual,
  periodoQuincenal,
  type IncidenteInforme,
  type PeriodoInforme,
} from '../dominio/informe-sede';
import type { AuditoriaInformesPort } from './auditoria-informes.port';
import type { Consultor } from './panel.use-case';

export const MESES_RETROACTIVOS = 12;
/** Informes generados como maximo por pasada: una sede a la vez, sin acaparar la API. */
export const INFORMES_POR_PASADA = 24;

/** Datos de Operaciones de un incidente (sin contenido del reporte). */
export interface IncidenteOperaciones {
  readonly id: string;
  readonly referencia: string;
  readonly principalId: string | null;
  readonly categoriaId: string;
  readonly distritoId: string | null;
  readonly registradoEn: Date;
  readonly primeraAsignacion: Date | null;
  readonly cierre: Date | null;
  readonly estado: string;
  readonly resultado: 'ATENDIDO' | 'DESCARTADO' | null;
  readonly prioridad: string;
  readonly resumenCiudadano: string | null;
  readonly sedes: readonly { readonly sedeId: string; readonly institucion: string }[];
  readonly historial: IncidenteInforme['historial'];
}

/** Puertos hacia los modulos duenos de los datos, compuestos en la composicion. */
export interface FuenteInformes {
  pares(desdeMes: string, hastaMes: string): Promise<readonly { readonly sedeId: string; readonly mes: string }[]>;
  incidentes(sedeId: string, inicio: Date, fin: Date): Promise<readonly IncidenteOperaciones[]>;
  /** Reportes: descripcion (null si la conservacion la elimino), punto, categoria original e informante. */
  originales(ids: readonly string[]): Promise<ReadonlyMap<string, {
    readonly descripcion: string | null;
    readonly punto: { readonly latitud: number; readonly longitud: number } | null;
    readonly categoriaOriginalId: string;
    readonly modalidad: 'invitado' | 'cuenta';
    readonly telefonoInvitado: string | null;
    readonly autorUsuarioId: string | null;
  }>>;
  fotografias(ids: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /** Cantidad de heridos de la condicion medica vigente (sin las respuestas de la evaluacion). */
  heridos(ids: readonly string[]): Promise<ReadonlyMap<string, number | 'no_se' | null>>;
  /** Identidad: nombre y telefono autorizado de una cuenta ciudadana activa. */
  informanteCuenta(usuarioId: string): Promise<{ readonly nombre: string; readonly telefono: string | null } | null>;
  sedes(): Promise<ReadonlyMap<string, { readonly nombre: string; readonly institucion: string }>>;
  categorias(): Promise<ReadonlyMap<string, string>>;
  distritos(): ReadonlyMap<string, string>;
}

export interface InformeGuardado {
  readonly id: string;
  readonly sedeId: string;
  /** AAAA-MM-01. */
  readonly periodo: string;
  readonly generadoEn: Date;
  readonly incidentes: number;
  readonly tamano: number;
  /** Parte de este archivo (desde 1) y cantidad de partes del informe del mes. */
  readonly parte: number;
  readonly partes: number;
}

export interface InformesRepositorio {
  /** Claves `sede|AAAA-MM-01` ya archivadas entre los dos meses (inclusive). */
  existentes(desdeMes: string, hastaMes: string): Promise<ReadonlySet<string>>;
  /** Todas las partes del mes o ninguna; false si otra pasada ya lo guardo. */
  insertar(i: {
    readonly sedeId: string;
    readonly periodo: string;
    readonly partes: readonly { readonly incidentes: number; readonly bytes: Buffer; readonly sha256: string }[];
  }): Promise<boolean>;
  listar(f: { readonly sedeId: string | null; readonly desdeMes: string | null; readonly hastaMes: string | null }): Promise<readonly InformeGuardado[]>;
  obtener(id: string): Promise<(InformeGuardado & { readonly bytes: Buffer }) | null>;
}

export interface DependenciasInformes {
  readonly fuente: FuenteInformes;
  readonly repositorio: InformesRepositorio;
  readonly pdf: GeneradorPdfPort;
  readonly auditoria: AuditoriaInformesPort;
  /** Sede del operador (Identidad); null si no tiene. */
  readonly sedeDe: (usuarioId: string) => Promise<string | null>;
  readonly logger: Logger;
  readonly ahora?: () => Date;
  /** Incidentes como maximo por parte; por omision `INCIDENTES_POR_PARTE` (las pruebas lo reducen). */
  readonly incidentesPorParte?: number;
  /** despliegue-aws: con varias instancias, una sola ejecuta cada pasada programada. */
  readonly exclusion?: ExclusionTareas;
}

export class InformeNoDisponibleError extends Error {
  constructor() {
    super('Informe no disponible');
    this.name = 'InformeNoDisponibleError';
  }
}
export class ConsultaInformesInvalidaError extends Error {
  constructor(readonly campos: readonly string[]) {
    super('Consulta de informes no valida');
    this.name = 'ConsultaInformesInvalidaError';
  }
}
export class InformeNoPermitidoError extends Error {
  constructor() {
    super('Accion de informes no permitida');
    this.name = 'InformeNoPermitidoError';
  }
}
export class SinSedeInformesError extends Error {
  constructor() {
    super('Operador sin sede');
    this.name = 'SinSedeInformesError';
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const INSTITUCIONES = new Map([['pnp', 'PNP'], ['serenazgo', 'Serenazgo'], ['samu', 'SAMU'], ['bomberos', 'Bomberos']]);

const aVista = (i: InformeGuardado, sedes: ReadonlyMap<string, { readonly nombre: string; readonly institucion: string }>) => ({
  id: i.id,
  sede: { id: i.sedeId, nombre: sedes.get(i.sedeId)?.nombre ?? null, institucion: sedes.get(i.sedeId)?.institucion ?? null },
  periodo: i.periodo,
  generadoEn: i.generadoEn.toISOString(),
  incidentes: i.incidentes,
  tamano: i.tamano,
  parte: i.parte,
  partes: i.partes,
});

/** Sufijo del nombre de archivo de una parte; vacio si el informe tiene una sola. */
const sufijoParte = (parte: number, partes: number) => (partes > 1 ? `-parte-${parte}-de-${partes}` : '');

export const INTERVALO_INFORMES_MS = 60 * 60 * 1000;

export class InformesSede {
  private enCurso = false;

  constructor(private readonly d: DependenciasInformes) {}

  /**
   * Al arrancar y cada hora (patron de la conservacion); nunca dos pasadas a la vez en el proceso y, con
   * exclusion, tampoco entre instancias: si otra ya la ejecuta, esta vuelta se omite.
   */
  programar(intervaloMs: number = INTERVALO_INFORMES_MS): () => void {
    const correr = () => {
      if (this.enCurso) return;
      this.enCurso = true;
      const exclusion = this.d.exclusion;
      (exclusion ? exclusion.ejecutarSiLibre('informes-sede', () => this.pasada()) : this.pasada())
        .then((r) => {
          if (r && (r.generados || r.fallidos)) {
            this.d.logger.registrar({ evento: 'informe_sede', resultado: 'pasada', detalle: { generados: r.generados, fallidos: r.fallidos, pendientes: r.pendientes } });
          }
        })
        .catch((e: unknown) => this.d.logger.registrar({ evento: 'informe_sede', resultado: 'fallo', error: e instanceof Error ? e.name : 'desconocido' }))
        .finally(() => {
          this.enCurso = false;
        });
    };
    correr();
    const t = setInterval(correr, intervaloMs);
    t.unref();
    return () => clearInterval(t);
  }

  private ahora() {
    return this.d.ahora ? this.d.ahora() : new Date();
  }

  /**
   * Arma el informe de una sede y periodo y genera el PDF de cada parte, o solo el de `soloParte` (desde 1).
   * Una parte inexistente es una consulta no valida en el campo `parte`.
   */
  async generar(sedeId: string, periodo: PeriodoInforme, origen: 'automatico' | 'operador', soloParte?: number) {
    const f = this.d.fuente;
    const generadoEn = this.ahora();
    const [incidentes, sedes, categorias] = await Promise.all([f.incidentes(sedeId, periodo.inicio, periodo.fin), f.sedes(), f.categorias()]);
    const sede = sedes.get(sedeId);
    if (!sede) throw new InformeNoDisponibleError();
    const ids = incidentes.map((i) => i.id);
    const [originales, fotos, heridos] = await Promise.all([f.originales(ids), f.fotografias(ids), f.heridos(ids)]);
    const autores = new Map<string, { readonly nombre: string; readonly telefono: string | null } | null>();
    for (const o of originales.values()) {
      if (o.modalidad === 'cuenta' && o.autorUsuarioId && !autores.has(o.autorUsuarioId)) {
        autores.set(o.autorUsuarioId, await f.informanteCuenta(o.autorUsuarioId));
      }
    }
    const distritos = f.distritos();
    const datos: IncidenteInforme[] = incidentes.map((i) => {
      const o = originales.get(i.id);
      const cuenta = o?.autorUsuarioId ? autores.get(o.autorUsuarioId) ?? null : null;
      const original = o && o.categoriaOriginalId !== i.categoriaId ? categorias.get(o.categoriaOriginalId) ?? o.categoriaOriginalId : null;
      return {
        id: i.id,
        referencia: i.referencia,
        principalId: i.principalId,
        sedes: i.sedes.map((s) => s.sedeId),
        categoria: categorias.get(i.categoriaId) ?? i.categoriaId,
        categoriaOriginal: original,
        distrito: i.distritoId ? distritos.get(i.distritoId) ?? i.distritoId : null,
        punto: o?.punto ?? null,
        registradoEn: i.registradoEn,
        primeraAsignacion: i.primeraAsignacion,
        cierre: i.cierre,
        estado: i.estado,
        resultado: i.resultado,
        prioridad: i.prioridad,
        informante: {
          modalidad: o?.modalidad ?? 'invitado',
          telefono: o?.modalidad === 'cuenta' ? cuenta?.telefono ?? null : o?.telefonoInvitado ?? null,
          nombre: cuenta?.nombre ?? null,
        },
        descripcion: o?.descripcion ?? null,
        resumenCiudadano: i.resumenCiudadano,
        historial: i.historial,
        samu: { participo: i.sedes.some((s) => s.institucion === 'samu'), cantidadHeridos: heridos.get(i.id) ?? null },
        fotografias: fotos.get(i.id) ?? 0,
      };
    });
    const entrada = { sede: { id: sedeId, ...sede }, periodo, generadoEn, origen, incidentes: datos, instituciones: INSTITUCIONES };
    const todas = partesInformeSede(entrada, this.d.incidentesPorParte ?? INCIDENTES_POR_PARTE);
    if (soloParte !== undefined && (soloParte < 1 || soloParte > todas.length)) throw new ConsultaInformesInvalidaError(['parte']);
    const elegidas = soloParte === undefined ? todas.map((p, k) => ({ ...p, parte: k + 1 })) : [{ ...todas[soloParte - 1]!, parte: soloParte }];
    // Una parte a la vez: la memoria queda acotada por el limite de la parte.
    const partes: { readonly parte: number; readonly casos: number; readonly bytes: Buffer }[] = [];
    for (const p of elegidas) partes.push({ parte: p.parte, casos: p.casos, bytes: await this.d.pdf.generar(p.documento) });
    return { partes, total: todas.length, casos: todas.reduce((n, p) => n + p.casos, 0), sede, generadoEn };
  }

  /**
   * Pasada periodica (D2, D10): genera los informes mensuales que faltan de los ultimos 12 meses ya
   * terminados, una sede a la vez. Un fallo se registra sin datos personales y se reintenta en la pasada
   * siguiente; dos pasadas simultaneas dejan un solo informe (restriccion unica).
   */
  async pasada(): Promise<{ readonly generados: number; readonly fallidos: number; readonly pendientes: number }> {
    const meses = mesesCerrados(this.ahora(), MESES_RETROACTIVOS);
    const desde = meses.at(-1)!;
    const hasta = meses[0]!;
    const [pares, existentes] = await Promise.all([this.d.fuente.pares(desde, hasta), this.d.repositorio.existentes(desde, hasta)]);
    const faltan = pares.filter((p) => !existentes.has(`${p.sedeId}|${p.mes}`));
    let generados = 0;
    let fallidos = 0;
    for (const p of faltan.slice(0, INFORMES_POR_PASADA)) {
      const periodo = periodoMensual(p.mes);
      try {
        const g = await this.generar(p.sedeId, periodo, 'automatico');
        const partes = g.partes.map((x) => ({ incidentes: x.casos, bytes: x.bytes, sha256: createHash('sha256').update(x.bytes).digest('hex') }));
        if (await this.d.repositorio.insertar({ sedeId: p.sedeId, periodo: periodo.desde, partes })) {
          generados += 1;
          await this.d.auditoria.registrar({
            accion: 'generar_mensual', sedeId: p.sedeId, periodoDesde: periodo.desde, periodoHasta: periodo.hasta, actorTipo: 'sistema', actorUsuarioId: null,
          });
        }
      } catch (e) {
        fallidos += 1;
        this.d.logger.registrar({
          evento: 'informe_sede', resultado: 'fallido', error: e instanceof Error ? e.name : 'desconocido', detalle: { sedeId: p.sedeId, periodo: periodo.desde },
        });
      }
    }
    return { generados, fallidos, pendientes: Math.max(0, faltan.length - generados - fallidos) };
  }

  private async sedeConsultor(c: Consultor): Promise<string | null> {
    if (c.rol === 'administrador') return null;
    const sede = await this.d.sedeDe(c.usuarioId);
    if (!sede) throw new SinSedeInformesError();
    return sede;
  }

  /** Lista: el operador solo los de su sede; el administrador, todos (filtrables por sede y meses). */
  async listar(c: Consultor, q: Record<string, unknown>) {
    const campos = Object.keys(q).filter((k) => !['sedeId', 'desde', 'hasta'].includes(k));
    const texto = (k: string, re: RegExp) => {
      const v = q[k];
      if (v === undefined) return null;
      if (typeof v !== 'string' || !re.test(v)) {
        campos.push(k);
        return null;
      }
      return v;
    };
    const sedeFiltro = texto('sedeId', UUID);
    const desde = texto('desde', MES);
    const hasta = texto('hasta', MES);
    if (desde && hasta && desde > hasta) campos.push('hasta');
    if (c.rol === 'operador' && sedeFiltro) campos.push('sedeId');
    if (campos.length) throw new ConsultaInformesInvalidaError([...new Set(campos)]);
    const propia = await this.sedeConsultor(c);
    const [lista, sedes] = await Promise.all([
      this.d.repositorio.listar({ sedeId: propia ?? sedeFiltro, desdeMes: desde ? `${desde}-01` : null, hastaMes: hasta ? `${hasta}-01` : null }),
      this.d.fuente.sedes(),
    ]);
    return { elementos: lista.map((i) => aVista(i, sedes)) };
  }

  /** Descarga de un informe archivado; otra sede o inexistente: el mismo 404. Queda auditada. */
  async descargar(c: Consultor, id: string) {
    if (!UUID.test(id)) throw new InformeNoDisponibleError();
    const propia = await this.sedeConsultor(c);
    const i = await this.d.repositorio.obtener(id);
    if (!i || (propia && i.sedeId !== propia)) throw new InformeNoDisponibleError();
    const p = periodoMensual(i.periodo);
    await this.d.auditoria.registrar({
      accion: 'descargar_mensual', sedeId: i.sedeId, periodoDesde: p.desde, periodoHasta: p.hasta, actorTipo: c.rol, actorUsuarioId: c.usuarioId,
    });
    return { nombre: `informe-${i.periodo.slice(0, 7)}-${i.sedeId.slice(0, 8)}${sufijoParte(i.parte, i.partes)}.pdf`, bytes: i.bytes };
  }

  /**
   * Quincenal a demanda (D5): solo un operador, de su sede, para una quincena terminada o en curso
   * (parcial). No se archiva; queda la entrada `generar_quincenal`. Si el informe tiene varias partes se
   * entrega la pedida en `parte` (por omision la primera) junto con la cantidad de partes.
   */
  async quincenal(c: Consultor, cuerpo: unknown) {
    if (c.rol !== 'operador') throw new InformeNoPermitidoError();
    const b = cuerpo && typeof cuerpo === 'object' ? (cuerpo as Record<string, unknown>) : {};
    const campos = Object.keys(b).filter((k) => k !== 'mes' && k !== 'quincena' && k !== 'parte');
    if (typeof b.mes !== 'string' || !MES.test(b.mes)) campos.push('mes');
    if (b.quincena !== 1 && b.quincena !== 2) campos.push('quincena');
    if (b.parte !== undefined && (typeof b.parte !== 'number' || !Number.isInteger(b.parte) || b.parte < 1)) campos.push('parte');
    if (campos.length) throw new ConsultaInformesInvalidaError(campos);
    const periodo = periodoQuincenal(b.mes as string, b.quincena as 1 | 2);
    if (periodo.inicio.getTime() > this.ahora().getTime()) throw new ConsultaInformesInvalidaError(['quincena']);
    const sede = (await this.sedeConsultor(c))!;
    const parte = (b.parte as number | undefined) ?? 1;
    const g = await this.generar(sede, periodo, 'operador', parte);
    await this.d.auditoria.registrar({
      accion: 'generar_quincenal', sedeId: sede, periodoDesde: periodo.desde, periodoHasta: periodo.hasta, actorTipo: 'operador', actorUsuarioId: c.usuarioId,
    });
    return {
      nombre: `informe-quincenal-${periodo.desde}-a-${periodo.hasta}${sufijoParte(parte, g.total)}.pdf`,
      bytes: g.partes[0]!.bytes,
      parte,
      partes: g.total,
    };
  }
}
