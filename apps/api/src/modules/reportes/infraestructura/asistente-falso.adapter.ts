import type { AsistenteReportePort, CategoriaParaAsistente } from '../aplicacion/puertos/asistente.port';
import { ProveedorAsistenteError, type CodigoFalloProveedor } from '../aplicacion/puertos/asistente.port';

/** Comportamiento programado de una llamada al proveedor falso. */
export type RespuestaFalsa =
  | { readonly tipo: 'salida'; readonly valor: unknown; readonly demoraMs?: number }
  | { readonly tipo: 'fallo'; readonly codigo: CodigoFalloProveedor }
  /** No responde nunca y no atiende la senal: prueba que el caso de uso deja de esperar igual. */
  | { readonly tipo: 'colgado' };

/**
 * Doble del proveedor de IA para Jest (design D2). Devuelve las respuestas programadas en orden (la
 * ultima se repite) y registra exactamente lo que recibio, para comprobar que solo llegan el texto y el
 * catalogo. Nunca se compone en produccion.
 */
export class AsistenteFalsoAdapter implements AsistenteReportePort {
  readonly llamadas: { readonly argumentos: readonly unknown[] }[] = [];
  private readonly respuestas: RespuestaFalsa[];

  constructor(...respuestas: RespuestaFalsa[]) {
    this.respuestas = respuestas.length ? respuestas : [{ tipo: 'salida', valor: null }];
  }

  async sugerir(...argumentos: [string, readonly CategoriaParaAsistente[], AbortSignal]): Promise<unknown> {
    this.llamadas.push({ argumentos });
    const i = Math.min(this.llamadas.length - 1, this.respuestas.length - 1);
    const r = this.respuestas[i]!;
    if (r.tipo === 'fallo') throw new ProveedorAsistenteError(r.codigo);
    if (r.tipo === 'colgado') return new Promise(() => undefined);
    if (r.demoraMs) {
      const senal = argumentos[2];
      await new Promise<void>((resolver, rechazar) => {
        const t = setTimeout(resolver, r.demoraMs);
        senal.addEventListener('abort', () => {
          clearTimeout(t);
          rechazar(new ProveedorAsistenteError('timeout'));
        });
      });
    }
    return r.valor;
  }
}
