/**
 * Puerto hacia el proveedor de IA del asistente de redaccion (ADR-012). El adaptador solo transporta:
 * recibe el texto libre y el catalogo activo, y devuelve la salida del modelo sin interpretar. La
 * validacion es del caso de uso (dominio `sugerencia.ts`), para que no dependa de cada proveedor.
 */
export interface CategoriaParaAsistente {
  readonly id: string;
  readonly nombre: string;
}

export interface AsistenteReportePort {
  /**
   * Pide una sugerencia. Nunca recibe datos de la cuenta, ubicacion, telefono ni fotos. Debe abandonar
   * la llamada cuando `senal` se aborta. Los fallos se lanzan como ProveedorAsistenteError.
   */
  sugerir(texto: string, categorias: readonly CategoriaParaAsistente[], senal: AbortSignal): Promise<unknown>;
}

/** Codigos cerrados de fallo del proveedor. Nunca se conserva su mensaje, que podria repetir el texto. */
export type CodigoFalloProveedor = 'timeout' | 'cuota' | 'auth' | 'red' | 'respuesta';

export class ProveedorAsistenteError extends Error {
  constructor(readonly codigo: CodigoFalloProveedor) {
    super(`Proveedor de asistente no disponible: ${codigo}`);
    this.name = 'ProveedorAsistenteError';
  }
}

/** Limitador persistente de Identidad, visto desde el asistente: un limite por cuenta. */
export interface LimitadorSugerenciasPort {
  consumir(
    consumos: readonly { readonly tipo: 'sugerencia_cuenta'; readonly identificador: string; readonly maximo: number; readonly ventanaMs: number }[],
    ahora: Date,
  ): Promise<{ readonly permitido: boolean; readonly reintentarEnSegundos: number }>;
}
