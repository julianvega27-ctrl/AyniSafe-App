import type { AlmacenCache } from './cache.port';

/** Almacen en la memoria del proceso: valor por defecto y doble de pruebas. Acotado por numero de entradas. */
export class AlmacenMemoria implements AlmacenCache {
  private readonly entradas = new Map<string, { readonly valor: string; readonly vence: number }>();

  constructor(
    private readonly ahora: () => number = Date.now,
    private readonly maxEntradas = 1000,
  ) {}

  async leer(clave: string): Promise<string | null> {
    const e = this.entradas.get(clave);
    if (!e) return null;
    if (e.vence <= this.ahora()) {
      this.entradas.delete(clave);
      return null;
    }
    return e.valor;
  }

  async escribir(clave: string, valor: string, ttlMs: number): Promise<void> {
    if (this.entradas.size >= this.maxEntradas && !this.entradas.has(clave)) {
      const t = this.ahora();
      for (const [k, e] of this.entradas) if (e.vence <= t) this.entradas.delete(k);
      // Sigue lleno: se descarta la entrada mas antigua (orden de insercion).
      const primera = this.entradas.keys().next();
      if (this.entradas.size >= this.maxEntradas && !primera.done) this.entradas.delete(primera.value);
    }
    this.entradas.set(clave, { valor, vence: this.ahora() + ttlMs });
  }

  async borrarPrefijo(prefijo: string): Promise<void> {
    for (const k of [...this.entradas.keys()]) if (k.startsWith(prefijo)) this.entradas.delete(k);
  }

  async cerrar(): Promise<void> {
    this.entradas.clear();
  }
}
