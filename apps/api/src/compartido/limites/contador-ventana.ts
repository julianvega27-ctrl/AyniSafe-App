/**
 * Contador de ventana fija compartido entre instancias (cambio despliegue-aws, spec `plataforma/despliegue-nube`,
 * «Límites por dirección compartidos entre instancias»). Lo implementa el almacen Redis de la cache; los
 * limitadores lo usan si existe y, si falla o tarda, vuelven a su cuenta local en memoria.
 */
export interface ContadorVentana {
  /**
   * Suma 1 al contador de `clave` en su ventana de `ventanaMs` (la ventana empieza con el primer incremento)
   * y devuelve el total acumulado y lo que falta para que venza. Puede rechazar si el almacen no responde.
   * La clave ya debe venir sin datos personales (HMAC).
   */
  incrementar(clave: string, ventanaMs: number): Promise<{ readonly cantidad: number; readonly restanteMs: number }>;
}

/** Rechaza si `promesa` no termina en `plazoMs`; limpia el temporizador en ambos casos. */
export async function conPlazo<T>(promesa: Promise<T>, plazoMs: number): Promise<T> {
  let temporizador: NodeJS.Timeout | undefined;
  const vencida = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new Error('plazo')), plazoMs);
  });
  try {
    return await Promise.race([promesa, vencida]);
  } finally {
    clearTimeout(temporizador);
  }
}

/** Segundos de espera para `Retry-After`, nunca menos de 1. */
export const segundosDeEspera = (ms: number): number => Math.max(1, Math.ceil(ms / 1000));
