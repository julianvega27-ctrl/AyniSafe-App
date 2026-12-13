import { createHmac } from 'node:crypto';
import { conPlazo, segundosDeEspera, type ContadorVentana } from '../../../compartido/limites/contador-ventana';
import type { LimiteContactoPort } from '../aplicacion/contacto-publico.use-case';

const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
export const MAXIMO_POR_ORIGEN_HORA = 3;
export const MAXIMO_GLOBAL_DIA = 50;

/**
 * 3 mensajes por hora y origen y 50 al dia en total (protege la cuota de correo compartida con la recuperacion
 * de contrasena). No conserva la IP en claro. Con un contador compartido (Redis, varias instancias) la cuenta
 * es comun a todas; si ese contador falla o tarda mas que `plazoMs`, se aplica la cuenta local de la instancia
 * sin error visible (despliegue-aws). Sin contador compartido, reiniciar la instancia reinicia la cuenta.
 */
export class LimitadorContacto implements LimiteContactoPort {
  private readonly origenes = new Map<string, { inicio: number; cantidad: number }>();
  private dia = { inicio: 0, cantidad: 0 };

  constructor(
    private readonly secreto: string,
    private readonly ahora: () => number = Date.now,
    private readonly compartido: ContadorVentana | null = null,
    private readonly plazoMs = 300,
  ) {}

  async consumir(origen: string): Promise<number | null> {
    const clave = createHmac('sha256', this.secreto).update(`contacto:${origen}`).digest('hex');
    if (this.compartido) {
      try {
        return await conPlazo(this.consumirCompartido(this.compartido, clave), this.plazoMs);
      } catch {
        // Respaldo: la cuenta local de esta instancia.
      }
    }
    return this.consumirLocal(clave);
  }

  private async consumirCompartido(contador: ContadorVentana, clave: string): Promise<number | null> {
    const porOrigen = await contador.incrementar(`contacto:origen:${clave}`, HORA_MS);
    if (porOrigen.cantidad > MAXIMO_POR_ORIGEN_HORA) return segundosDeEspera(porOrigen.restanteMs);
    const global = await contador.incrementar('contacto:dia', DIA_MS);
    if (global.cantidad > MAXIMO_GLOBAL_DIA) return segundosDeEspera(global.restanteMs);
    return null;
  }

  private consumirLocal(clave: string): number | null {
    const ahora = this.ahora();
    for (const [k, v] of this.origenes) if (ahora >= v.inicio + HORA_MS) this.origenes.delete(k);
    if (ahora >= this.dia.inicio + DIA_MS) this.dia = { inicio: ahora, cantidad: 0 };
    const v = this.origenes.get(clave) ?? { inicio: ahora, cantidad: 0 };
    if (v.cantidad >= MAXIMO_POR_ORIGEN_HORA) return segundosDeEspera(v.inicio + HORA_MS - ahora);
    // El tope global acota tambien el tamano del mapa: como mucho 50 origenes vivos.
    if (this.dia.cantidad >= MAXIMO_GLOBAL_DIA) return segundosDeEspera(this.dia.inicio + DIA_MS - ahora);
    v.cantidad++;
    this.dia.cantidad++;
    this.origenes.set(clave, v);
    return null;
  }
}
