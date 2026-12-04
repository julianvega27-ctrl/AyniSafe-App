/** Datos de contacto publicados en la pagina publica (autorizados por el responsable el 04/12/2026). */
export const CORREO_CONTACTO = 'julian.vega.27@unsch.edu.pe';
export const TELEFONO_CONTACTO = { visible: '+51 989 755 849', enlace: '+51989755849' } as const;
export const LUGAR_CONTACTO = 'Ayacucho, Perú';

/** Numeros del aviso de emergencia acordado para la portada. */
export const NUMEROS_EMERGENCIA = ['105', '106', '116'] as const;

/**
 * Enlace de la APK (GitHub Releases), fijado al compilar con `VITE_APK_URL`. Solo se admite https;
 * sin un valor valido la descarga se declara «Aún no disponible».
 */
export function enlaceApk(): string | null {
  const valor = String(import.meta.env.VITE_APK_URL ?? '').trim();
  return valor.startsWith('https:') ? valor : null;
}
