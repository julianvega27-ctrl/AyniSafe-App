import { ASUNTO_CONTACTO, redactarAviso, validarContacto } from '../dominio/contacto-publico';

/** Entrega del aviso al destinatario fijado por el servidor. La aporta la composicion. */
export interface AvisoContactoPort {
  enviar(asunto: string, texto: string): Promise<void>;
}

export interface LimiteContactoPort {
  /** `null` si se admite; si no, segundos de espera. */
  consumir(origen: string): Promise<number | null>;
}

export type ResultadoEnvioContacto =
  | { readonly tipo: 'recibido' }
  | { readonly tipo: 'descartado' }
  | { readonly tipo: 'invalido'; readonly campos: Readonly<Record<string, string>> }
  | { readonly tipo: 'limite'; readonly segundos: number }
  | { readonly tipo: 'no_disponible'; readonly causa: 'sin_destino' | 'envio' };

/** Recibe un mensaje de contacto y lo envia por correo. No guarda nada. */
export class EnviarContactoPublico {
  constructor(private readonly aviso: AvisoContactoPort | null, private readonly limite: LimiteContactoPort) {}

  async ejecutar(entrada: unknown, origen: string): Promise<ResultadoEnvioContacto> {
    const r = validarContacto(entrada);
    if (!r.ok) return { tipo: 'invalido', campos: r.campos };
    if (r.trampa) return { tipo: 'descartado' };
    if (!this.aviso) return { tipo: 'no_disponible', causa: 'sin_destino' };
    const segundos = await this.limite.consumir(origen);
    if (segundos !== null) return { tipo: 'limite', segundos };
    try {
      await this.aviso.enviar(ASUNTO_CONTACTO, redactarAviso(r.mensaje));
    } catch {
      return { tipo: 'no_disponible', causa: 'envio' };
    }
    return { tipo: 'recibido' };
  }
}
