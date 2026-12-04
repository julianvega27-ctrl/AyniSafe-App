import { createHmac } from 'node:crypto';
import type { LimiteContactoPort } from '../aplicacion/contacto-publico.use-case';

const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
export const MAXIMO_POR_ORIGEN_HORA = 3;
export const MAXIMO_GLOBAL_DIA = 50;

/**
 * Cuota local por instancia: 3 mensajes por hora y origen y 50 al dia en total (protege la cuota de correo
 * compartida con la recuperacion de contrasena). No conserva la IP en claro; reiniciar la instancia la reinicia.
 */
export class LimitadorContacto implements LimiteContactoPort {
  private readonly origenes = new Map<string, { inicio: number; cantidad: number }>();
  private dia = { inicio: 0, cantidad: 0 };

  constructor(private readonly secreto: string, private readonly ahora: () => number = Date.now) {}

  consumir(origen: string): number | null {
    const ahora = this.ahora();
    for (const [k, v] of this.origenes) if (ahora >= v.inicio + HORA_MS) this.origenes.delete(k);
    if (ahora >= this.dia.inicio + DIA_MS) this.dia = { inicio: ahora, cantidad: 0 };
    const clave = createHmac('sha256', this.secreto).update(`contacto:${origen}`).digest('hex');
    const v = this.origenes.get(clave) ?? { inicio: ahora, cantidad: 0 };
    if (v.cantidad >= MAXIMO_POR_ORIGEN_HORA) return espera(v.inicio + HORA_MS - ahora);
    // El tope global acota tambien el tamano del mapa: como mucho 50 origenes vivos.
    if (this.dia.cantidad >= MAXIMO_GLOBAL_DIA) return espera(this.dia.inicio + DIA_MS - ahora);
    v.cantidad++;
    this.dia.cantidad++;
    this.origenes.set(clave, v);
    return null;
  }
}

const espera = (ms: number): number => Math.max(1, Math.ceil(ms / 1000));
