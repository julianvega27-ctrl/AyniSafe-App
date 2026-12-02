/**
 * Puerto de la cache de aplicacion (spec `plataforma/cache-aplicacion`). Los casos de uso dependen solo de
 * este contrato: Redis o la memoria del proceso se eligen en la composicion.
 */
export interface CachePort {
  /**
   * Devuelve el valor vigente de `clave` o lo calcula con `cargar` y lo guarda `ttlMs`. Las llamadas
   * concurrentes de una misma clave comparten un solo calculo. Si la cache falla o no responde a tiempo,
   * calcula directamente: la cache nunca produce un error visible.
   */
  cargarSiFalta<T>(tipo: string, clave: string, ttlMs: number, cargar: () => Promise<T>): Promise<T>;
  /** Borra las entradas cuya clave empieza por `prefijo`. Un fallo se registra y no se propaga. */
  borrarPrefijo(prefijo: string): Promise<void>;
  cerrar(): Promise<void>;
}

/** Almacen de bajo nivel (texto con vencimiento) sobre el que se construye la cache. */
export interface AlmacenCache {
  leer(clave: string): Promise<string | null>;
  escribir(clave: string, valor: string, ttlMs: number): Promise<void>;
  borrarPrefijo(prefijo: string): Promise<void>;
  cerrar(): Promise<void>;
}
