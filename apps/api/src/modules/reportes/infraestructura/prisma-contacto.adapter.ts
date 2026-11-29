import type { PrismaClient } from '../../../generated/prisma/client';
import type { ContactoRepositorio, DatosContactoEnvio, ModalidadContacto } from '../aplicacion/puertos/contacto.port';

/** Contacto del envio y auditoria de entregas (consolidacion-telefono-contacto). */
export class PrismaContactoAdapter implements ContactoRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  async datosContacto(incidenteId: string): Promise<DatosContactoEnvio | null> {
    const fila = await this.prisma.envioIncidente.findUnique({
      where: { incidenteId },
      select: { modalidad: true, telefonoContacto: true, autorUsuarioId: true },
    });
    if (!fila) return null;
    return {
      modalidad: fila.modalidad === 'cuenta' ? 'cuenta' : 'invitado',
      telefonoContacto: fila.modalidad === 'invitado' ? fila.telefonoContacto : null,
      autorUsuarioId: fila.modalidad === 'cuenta' ? fila.autorUsuarioId : null,
    };
  }

  async registrarAcceso(incidenteId: string, usuarioId: string, modalidad: ModalidadContacto, ahora: Date): Promise<void> {
    await this.prisma.accesoContacto.create({ data: { incidenteId, usuarioId, modalidad, accedidoEn: ahora } });
  }
}
