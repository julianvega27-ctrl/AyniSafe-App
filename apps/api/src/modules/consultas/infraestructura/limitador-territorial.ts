import { createHmac } from 'node:crypto';
import { conPlazo, segundosDeEspera, type ContadorVentana } from '../../../compartido/limites/contador-ventana';

const VENTANA_MS = 60000;
const MAXIMO_POR_VENTANA = 60;

/**
 * 60 consultas de resolucion por minuto e IP. No conserva IP ni coordenadas en claro. Con un contador
 * compartido (Redis, varias instancias) la cuenta es comun; si falla o tarda, se aplica la cuenta local
 * de la instancia sin error visible (despliegue-aws).
 */
export class LimitadorTerritorial {
  private readonly ventanas = new Map<string, { inicio: number; cantidad: number }>();
  constructor(
    private readonly secreto: string,
    private readonly ahora: () => number = Date.now,
    private readonly maximoClaves = 10000,
    private readonly compartido: ContadorVentana | null = null,
    private readonly plazoMs = 300,
  ) {}

  async consumir(ip: string): Promise<number | null> {
    const clave = createHmac('sha256', this.secreto).update(`territorio:${ip}`).digest('hex');
    if (this.compartido) {
      try {
        const r = await conPlazo(this.compartido.incrementar(`territorio:${clave}`, VENTANA_MS), this.plazoMs);
        return r.cantidad > MAXIMO_POR_VENTANA ? segundosDeEspera(r.restanteMs) : null;
      } catch {
        // Respaldo: la cuenta local de esta instancia.
      }
    }
    return this.consumirLocal(clave);
  }

  private consumirLocal(clave: string): number | null {
    const ahora = this.ahora();
    for (const [k, v] of this.ventanas) if (ahora >= v.inicio + VENTANA_MS) this.ventanas.delete(k);
    let v = this.ventanas.get(clave);
    if (!v) {
      if (this.ventanas.size >= this.maximoClaves) {
        const vence = Math.min(...[...this.ventanas.values()].map(x => x.inicio + VENTANA_MS));
        return segundosDeEspera(vence - ahora);
      }
      v = { inicio: ahora, cantidad: 0 };
      this.ventanas.set(clave, v);
    }
    if (v.cantidad >= MAXIMO_POR_VENTANA) return segundosDeEspera(v.inicio + VENTANA_MS - ahora);
    v.cantidad++;
    return null;
  }
}
