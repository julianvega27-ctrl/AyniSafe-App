import {
  ConflictoError,
  DatosInvalidosError,
  esObjetoPlano,
  NoEncontradoError,
  sinCamposExtra,
  type ErroresCampos,
} from '../../../compartido/errores-administracion';
import {
  aContactoPublico,
  CAMPOS_CONTACTO,
  fechaLima,
  MAXIMO_CONTACTOS_ACTIVOS,
  ordenarContactos,
  validarCamposContacto,
  type Contacto,
  type ContactoPublico,
  type DatosContacto,
} from '../dominio/contactos';

export type AccionContacto = 'crear' | 'editar' | 'desactivar' | 'reactivar';

export interface CambioContacto {
  readonly contactoId: string;
  readonly nombreContacto: string;
  readonly accion: AccionContacto;
  readonly actorUsuarioId: string;
  readonly creadoEn: Date;
}

/** Consolidacion 11: `contactos_emergencia` e `historial_contactos`, tablas propias de Consultas. */
export interface ContactosRepositorio {
  listar(soloActivos: boolean): Promise<Contacto[]>;
  /** Inserta el contacto y su fila de historial en una transaccion; null si se alcanzo el tope de activos. */
  crear(datos: DatosContacto, actor: string, maximoActivos: number): Promise<Contacto | null>;
  /**
   * En una transaccion: bloquea el contacto, aplica `cambios` y registra `accion`. `sin_cambios` si los
   * valores ya eran esos; `limite` si una reactivacion superaria el tope de activos.
   */
  actualizar(
    id: string,
    cambios: Partial<DatosContacto> & { readonly activo?: boolean },
    actor: string,
    maximoActivos: number,
  ): Promise<{ readonly tipo: 'actualizado'; readonly contacto: Contacto; readonly accion: AccionContacto } | { readonly tipo: 'no_encontrado' | 'sin_cambios' | 'limite' }>;
  historial(limite: number): Promise<CambioContacto[]>;
}

export type NombresActores = (ids: readonly string[]) => Promise<ReadonlyMap<string, string>>;

export interface CatalogoDistritos {
  readonly ids: readonly string[];
  readonly nombre: (id: string) => string | undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMITE = () =>
  new ConflictoError('LIMITE_CONTACTOS', `Puede haber como máximo ${MAXIMO_CONTACTOS_ACTIVOS} contactos activos. Desactiva alguno antes de agregar otro.`);

/** Contactos activos en el orden de la app, con la forma que ya lee la app (RF36). */
export async function contactosPublicos(repositorio: ContactosRepositorio, distritos: CatalogoDistritos): Promise<ContactoPublico[]> {
  return ordenarContactos(await repositorio.listar(true), distritos.ids).map((c) => aContactoPublico(c, distritos.nombre));
}

/**
 * Gestion de los contactos de emergencia por el administrador (RF25, decision del 29/11/2026): crear,
 * editar, desactivar y reactivar sin motivo y sin borrador; el historial registra quien y cuando.
 */
export class AdministrarContactos {
  constructor(
    private readonly repositorio: ContactosRepositorio,
    private readonly distritos: CatalogoDistritos,
    private readonly nombres: NombresActores,
    private readonly ahora: () => Date,
  ) {}

  async consultar() {
    const [lista, historial] = await Promise.all([this.repositorio.listar(false), this.repositorio.historial(100)]);
    const nombres = await this.nombres(historial.map((h) => h.actorUsuarioId));
    return {
      contactos: ordenarContactos(lista, this.distritos.ids).map((c) => this.vista(c)),
      historial: historial.map((h) => ({
        contactoId: h.contactoId,
        contacto: h.nombreContacto,
        accion: h.accion,
        actorNombre: nombres.get(h.actorUsuarioId) ?? null,
        creadoEn: h.creadoEn.toISOString(),
      })),
    };
  }

  async crear(cuerpo: unknown, actor: string) {
    if (!esObjetoPlano(cuerpo)) throw new DatosInvalidosError({ cuerpo: 'El cuerpo debe ser un objeto JSON.' });
    const campos: ErroresCampos = {};
    sinCamposExtra(cuerpo, CAMPOS_CONTACTO, campos);
    const datos = validarCamposContacto(cuerpo, true, new Set(this.distritos.ids), fechaLima(this.ahora()), campos);
    if (Object.keys(campos).length) throw new DatosInvalidosError(campos);
    const creado = await this.repositorio.crear(datos as DatosContacto, actor, MAXIMO_CONTACTOS_ACTIVOS);
    if (!creado) throw LIMITE();
    return { contacto: this.vista(creado) };
  }

  async cambiar(id: string, cuerpo: unknown, actor: string) {
    if (!UUID.test(id)) throw new NoEncontradoError();
    if (!esObjetoPlano(cuerpo)) throw new DatosInvalidosError({ cuerpo: 'El cuerpo debe ser un objeto JSON.' });
    const campos: ErroresCampos = {};
    sinCamposExtra(cuerpo, [...CAMPOS_CONTACTO, 'activo'], campos);
    const datos = validarCamposContacto(cuerpo, false, new Set(this.distritos.ids), fechaLima(this.ahora()), campos);
    const tieneDatos = CAMPOS_CONTACTO.some((c) => c in cuerpo);
    if ('activo' in cuerpo && typeof cuerpo.activo !== 'boolean') campos.activo = 'Indica true o false.';
    if ('activo' in cuerpo && tieneDatos) campos.cuerpo = 'Cambia los datos o el estado, no ambos a la vez.';
    if (!('activo' in cuerpo) && !tieneDatos) campos.cuerpo = 'Envía al menos un campo para cambiar.';
    if (Object.keys(campos).length) throw new DatosInvalidosError(campos);
    const cambios = 'activo' in cuerpo ? { activo: cuerpo.activo as boolean } : datos;
    const r = await this.repositorio.actualizar(id.toLowerCase(), cambios, actor, MAXIMO_CONTACTOS_ACTIVOS);
    if (r.tipo !== 'actualizado') {
      if (r.tipo === 'no_encontrado') throw new NoEncontradoError();
      if (r.tipo === 'sin_cambios') throw new ConflictoError('SIN_CAMBIOS', 'El contacto ya tenía esos datos: no se registró ningún cambio.');
      throw LIMITE();
    }
    return { contacto: this.vista(r.contacto) };
  }

  private vista(c: Contacto) {
    return {
      id: c.id,
      institucion: c.institucion,
      nombre: c.nombre,
      numero: c.numero,
      distritoId: c.distritoId,
      cobertura: aContactoPublico(c, this.distritos.nombre).cobertura,
      fuente: c.fuente,
      verificadoEn: c.verificadoEn,
      activo: c.activo,
      actualizadoEn: c.actualizadoEn.toISOString(),
    };
  }
}
