import type { ContactoRepositorio, ModalidadContacto, TelefonoAutorizadoPort } from './puertos/contacto.port';

/** Resultado de la entrega: el numero, o el motivo `no_compartido` sin numero. */
export type ContactoInformante =
  | { readonly modalidad: ModalidadContacto; readonly telefono: string; readonly motivo: null }
  | { readonly modalidad: ModalidadContacto; readonly telefono: null; readonly motivo: 'no_compartido' };

/**
 * Entrega del telefono de contacto (consolidacion-telefono-contacto, documento 11 §1). Consultas
 * autoriza antes de llamar (responsable de la principal, caso abierto, sin vinculo). Aqui se
 * resuelve el numero segun la modalidad y se audita la entrega ANTES de devolverlo: si la auditoria
 * falla, el error se propaga y no sale ningun numero.
 */
export class LecturaContacto {
  constructor(
    private readonly repositorio: ContactoRepositorio,
    private readonly telefonoAutorizado: TelefonoAutorizadoPort,
    private readonly ahora: () => Date,
  ) {}

  /** Null si el envio no existe (Consultas lo trata como no disponible). */
  async contacto(incidenteId: string, operadorId: string): Promise<ContactoInformante | null> {
    const datos = await this.repositorio.datosContacto(incidenteId);
    if (!datos) return null;
    const telefono =
      datos.modalidad === 'invitado'
        ? datos.telefonoContacto
        : datos.autorUsuarioId
          ? await this.telefonoAutorizado(datos.autorUsuarioId)
          : null;
    if (!telefono) return { modalidad: datos.modalidad, telefono: null, motivo: 'no_compartido' };
    await this.repositorio.registrarAcceso(incidenteId, operadorId, datos.modalidad, this.ahora());
    return { modalidad: datos.modalidad, telefono, motivo: null };
  }
}
