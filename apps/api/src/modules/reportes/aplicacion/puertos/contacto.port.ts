/** Modalidad del envio original (P4.1): invitado o con cuenta. */
export type ModalidadContacto = 'invitado' | 'cuenta';

/** Datos del envio necesarios para resolver el contacto. Nunca salen de Reportes tal cual. */
export interface DatosContactoEnvio {
  readonly modalidad: ModalidadContacto;
  /** Solo en modalidad invitado (obligatorio desde P4.1). */
  readonly telefonoContacto: string | null;
  /** Solo en modalidad cuenta. */
  readonly autorUsuarioId: string | null;
}

/**
 * Persistencia del contacto (consolidacion-telefono-contacto): lectura del envio y auditoria de cada
 * entrega. La auditoria no recibe ni guarda el numero.
 */
export interface ContactoRepositorio {
  datosContacto(incidenteId: string): Promise<DatosContactoEnvio | null>;
  registrarAcceso(incidenteId: string, usuarioId: string, modalidad: ModalidadContacto, ahora: Date): Promise<void>;
}

/**
 * Puerto hacia Identidad: telefono de una cuenta ciudadana activa con autorizacion vigente, o null.
 * No distingue «sin telefono» de «sin autorizacion».
 */
export type TelefonoAutorizadoPort = (usuarioId: string) => Promise<string | null>;
